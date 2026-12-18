from uuid import UUID, uuid4

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models import (
    Categoria,
    InventarioItem,
    Marca,
    Presentacion,
    Producto,
    Subcategoria,
)
from ..schemas.admin import (
    AdminCatalogoOpciones,
    AdminCategoriaCreate,
    AdminCategoriaOut,
    AdminCategoriaUpdate,
    AdminProductoInput,
    AdminProductoOut,
)


class AdminCatalogNotFoundError(Exception):
    """Raised when an admin catalog entity does not exist."""


class AdminCatalogConflictError(Exception):
    """Raised when catalog data conflicts with an existing database constraint."""


class AdminCatalogService:
    @staticmethod
    def list_options(db: Session) -> AdminCatalogoOpciones:
        categorias = db.scalars(
            select(Categoria).order_by(Categoria.nombre.asc())
        ).all()
        marcas = db.scalars(
            select(Marca)
            .where(Marca.activo.is_(True))
            .order_by(Marca.nombre.asc())
        ).all()
        presentaciones = db.scalars(
            select(Presentacion).order_by(Presentacion.volumen_ml.asc())
        ).all()
        return AdminCatalogoOpciones(
            categorias=[AdminCategoriaOut.model_validate(item) for item in categorias],
            marcas=marcas,
            presentaciones=presentaciones,
        )

    @staticmethod
    def list_categories(db: Session) -> list[AdminCategoriaOut]:
        rows = db.scalars(select(Categoria).order_by(Categoria.nombre.asc())).all()
        return [AdminCategoriaOut.model_validate(row) for row in rows]

    @staticmethod
    def create_category(
        db: Session,
        payload: AdminCategoriaCreate,
    ) -> AdminCategoriaOut:
        category = Categoria(
            nombre=payload.nombre.strip(),
            descripcion=payload.descripcion,
            creado_en=func.now(),
        )
        db.add(category)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise AdminCatalogConflictError(
                "Ya existe una categoría con ese nombre."
            ) from exc
        db.refresh(category)
        return AdminCategoriaOut.model_validate(category)

    @staticmethod
    def update_category(
        db: Session,
        category_id: int,
        payload: AdminCategoriaUpdate,
    ) -> AdminCategoriaOut:
        category = db.get(Categoria, category_id)
        if category is None:
            raise AdminCatalogNotFoundError("No se encontró la categoría.")
        category.nombre = payload.nombre.strip()
        category.descripcion = payload.descripcion
        category.activo = payload.activo
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise AdminCatalogConflictError(
                "Ya existe una categoría con ese nombre."
            ) from exc
        db.refresh(category)
        return AdminCategoriaOut.model_validate(category)

    @staticmethod
    def list_products(db: Session) -> list[AdminProductoOut]:
        rows = db.execute(
            select(
                Producto,
                InventarioItem,
                Categoria,
                Subcategoria,
                Marca,
                Presentacion,
            )
            .join(InventarioItem, InventarioItem.producto_id == Producto.id)
            .join(Categoria, Categoria.id == Producto.categoria_id)
            .outerjoin(Subcategoria, Subcategoria.id == Producto.subcategoria_id)
            .join(Marca, Marca.id == Producto.marca_id)
            .join(Presentacion, Presentacion.id == Producto.presentacion_id)
            .order_by(Categoria.nombre.asc(), Producto.nombre.asc())
        ).all()
        return [
            AdminCatalogService._product_out(
                product,
                inventory,
                category,
                subcategory,
                brand,
                presentation,
            )
            for product, inventory, category, subcategory, brand, presentation in rows
        ]

    @staticmethod
    def create_product(
        db: Session,
        payload: AdminProductoInput,
    ) -> AdminProductoOut:
        category, brand, presentation, subcategory = AdminCatalogService._validate_refs(
            db,
            payload,
        )
        product = Producto(
            id=uuid4(),
            sku=AdminCatalogService._clean_optional(payload.sku),
            nombre=payload.producto.strip(),
            categoria_id=category.id,
            subcategoria_id=subcategory.id if subcategory else None,
            marca_id=brand.id,
            presentacion_id=presentation.id,
            anejo_anos=payload.anejo_anos,
            grado_alcoholico=payload.grado_alcoholico,
            es_pack=payload.es_pack,
            detalle_empaque=AdminCatalogService._clean_optional(payload.detalle_empaque),
            imagen_url=AdminCatalogService._clean_optional(payload.imagen_url),
            activo=payload.activo,
        )
        product.creado_en = product.actualizado_en = func.now()
        inventory = AdminCatalogService._inventory_from_payload(payload, product.id)
        db.add_all([product, inventory])
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise AdminCatalogConflictError(
                "No se pudo crear el producto. Revisa que el SKU y la variante de inventario no estén repetidos."
            ) from exc
        return AdminCatalogService._get_product_out(db, inventory.id)

    @staticmethod
    def update_product(
        db: Session,
        inventory_id: UUID,
        payload: AdminProductoInput,
    ) -> AdminProductoOut:
        inventory = db.get(InventarioItem, inventory_id)
        if inventory is None:
            raise AdminCatalogNotFoundError("No se encontró el producto.")
        product = db.get(Producto, inventory.producto_id)
        if product is None:
            raise AdminCatalogNotFoundError("No se encontró el producto.")
        category, brand, presentation, subcategory = AdminCatalogService._validate_refs(
            db,
            payload,
            allow_inactive_category=True,
        )
        product.sku = AdminCatalogService._clean_optional(payload.sku)
        product.nombre = payload.producto.strip()
        product.categoria_id = category.id
        product.subcategoria_id = subcategory.id if subcategory else None
        product.marca_id = brand.id
        product.presentacion_id = presentation.id
        product.anejo_anos = payload.anejo_anos
        product.grado_alcoholico = payload.grado_alcoholico
        product.es_pack = payload.es_pack
        product.detalle_empaque = AdminCatalogService._clean_optional(
            payload.detalle_empaque
        )
        product.imagen_url = AdminCatalogService._clean_optional(payload.imagen_url)
        product.activo = payload.activo
        product.actualizado_en = func.now()
        AdminCatalogService._apply_inventory_payload(inventory, payload)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise AdminCatalogConflictError(
                "No se pudo guardar el producto. Revisa que el SKU no esté repetido."
            ) from exc
        return AdminCatalogService._get_product_out(db, inventory_id)

    @staticmethod
    def _validate_refs(
        db: Session,
        payload: AdminProductoInput,
        allow_inactive_category: bool = False,
    ) -> tuple[Categoria, Marca, Presentacion, Subcategoria | None]:
        category = db.get(Categoria, payload.categoria_id)
        brand = db.get(Marca, payload.marca_id)
        presentation = db.get(Presentacion, payload.presentacion_id)
        subcategory = (
            db.get(Subcategoria, payload.subcategoria_id)
            if payload.subcategoria_id
            else None
        )
        if category is None or (not category.activo and not allow_inactive_category):
            raise AdminCatalogNotFoundError("Selecciona una categoría activa.")
        if brand is None or not brand.activo:
            raise AdminCatalogNotFoundError("Selecciona una marca activa.")
        if presentation is None:
            raise AdminCatalogNotFoundError("Selecciona una presentación válida.")
        if subcategory and subcategory.categoria_id != category.id:
            raise AdminCatalogConflictError(
                "La subcategoría seleccionada no pertenece a la categoría."
            )
        return category, brand, presentation, subcategory

    @staticmethod
    def _inventory_from_payload(
        payload: AdminProductoInput,
        product_id: UUID,
    ) -> InventarioItem:
        inventory = InventarioItem(
            id=uuid4(),
            producto_id=product_id,
            actualizado_en=func.now(),
        )
        AdminCatalogService._apply_inventory_payload(inventory, payload)
        return inventory

    @staticmethod
    def _apply_inventory_payload(
        inventory: InventarioItem,
        payload: AdminProductoInput,
    ) -> None:
        inventory.estado_fiscal = payload.estado_fiscal
        inventory.ubicacion = AdminCatalogService._clean_optional(payload.ubicacion)
        inventory.stock_actual = payload.stock_actual
        inventory.stock_minimo = payload.stock_minimo
        inventory.costo_compra_unitario = payload.costo_compra_unitario
        inventory.precio_referencia_tienda = payload.precio_referencia_tienda
        inventory.precio_reventa_min = payload.precio_reventa_min
        inventory.precio_reventa_max = payload.precio_reventa_max
        inventory.precio_venta_fijo = payload.precio_venta_fijo
        inventory.notas = payload.notas

    @staticmethod
    def _get_product_out(db: Session, inventory_id: UUID) -> AdminProductoOut:
        row = db.execute(
            select(
                Producto,
                InventarioItem,
                Categoria,
                Subcategoria,
                Marca,
                Presentacion,
            )
            .join(InventarioItem, InventarioItem.producto_id == Producto.id)
            .join(Categoria, Categoria.id == Producto.categoria_id)
            .outerjoin(Subcategoria, Subcategoria.id == Producto.subcategoria_id)
            .join(Marca, Marca.id == Producto.marca_id)
            .join(Presentacion, Presentacion.id == Producto.presentacion_id)
            .where(InventarioItem.id == inventory_id)
        ).first()
        if row is None:
            raise AdminCatalogNotFoundError("No se encontró el producto guardado.")
        return AdminCatalogService._product_out(*row)

    @staticmethod
    def _product_out(
        product: Producto,
        inventory: InventarioItem,
        category: Categoria,
        subcategory: Subcategoria | None,
        brand: Marca,
        presentation: Presentacion,
    ) -> AdminProductoOut:
        return AdminProductoOut(
            inventario_id=inventory.id,
            producto_id=product.id,
            sku=product.sku,
            producto=product.nombre,
            categoria_id=category.id,
            categoria=category.nombre,
            subcategoria_id=subcategory.id if subcategory else None,
            subcategoria=subcategory.nombre if subcategory else None,
            marca_id=brand.id,
            marca=brand.nombre,
            presentacion_id=presentation.id,
            presentacion=presentation.etiqueta,
            volumen_ml=presentation.volumen_ml,
            anejo_anos=product.anejo_anos,
            grado_alcoholico=product.grado_alcoholico,
            es_pack=product.es_pack,
            detalle_empaque=product.detalle_empaque,
            imagen_url=product.imagen_url,
            estado_fiscal=inventory.estado_fiscal,
            ubicacion=inventory.ubicacion,
            stock_actual=inventory.stock_actual,
            stock_minimo=inventory.stock_minimo,
            costo_compra_unitario=inventory.costo_compra_unitario,
            precio_referencia_tienda=inventory.precio_referencia_tienda,
            precio_reventa_min=inventory.precio_reventa_min,
            precio_reventa_max=inventory.precio_reventa_max,
            precio_venta_fijo=inventory.precio_venta_fijo,
            notas=inventory.notas,
            activo=product.activo,
        )

    @staticmethod
    def _clean_optional(value: str | None) -> str | None:
        cleaned = value.strip() if value else ""
        return cleaned or None
