from uuid import UUID

from sqlalchemy import case, func, or_, select, text
from sqlalchemy.orm import Session

from ..models import (
    CatalogoInventario,
    Categoria,
    InventarioItem,
    Marca,
    Producto,
)


class ProductoRepository:
    """Data access layer for vw_catalogo_inventario."""

    @staticmethod
    def list_productos(
        db: Session,
        q: str | None = None,
        categoria: str | None = None,
        marca: str | None = None,
    ) -> list[CatalogoInventario]:
        stmt = (
            select(CatalogoInventario)
            .join(Producto, Producto.id == CatalogoInventario.producto_id)
            .join(Categoria, Categoria.id == Producto.categoria_id)
            .join(Marca, Marca.id == Producto.marca_id)
            .where(
                Producto.activo.is_(True),
                Categoria.activo.is_(True),
                Marca.activo.is_(True),
            )
        )

        if q:
            pattern = f"%{q}%"
            stmt = stmt.where(
                or_(
                    CatalogoInventario.producto.ilike(pattern),
                    CatalogoInventario.marca.ilike(pattern),
                    CatalogoInventario.categoria.ilike(pattern),
                    CatalogoInventario.subcategoria.ilike(pattern),
                    CatalogoInventario.sku.ilike(pattern),
                    CatalogoInventario.detalle_empaque.ilike(pattern),
                )
            )

        if categoria:
            stmt = stmt.where(func.lower(CatalogoInventario.categoria) == categoria.lower())

        if marca:
            stmt = stmt.where(func.lower(CatalogoInventario.marca) == marca.lower())

        stmt = stmt.order_by(
            case((CatalogoInventario.stock_actual > 0, 0), else_=1),
            CatalogoInventario.categoria.asc(),
            CatalogoInventario.producto.asc(),
            CatalogoInventario.volumen_ml.asc(),
        )
        return list(db.scalars(stmt).all())

    @staticmethod
    def get_by_inventario_id(
        db: Session,
        inventario_id: UUID,
    ) -> CatalogoInventario | None:
        stmt = (
            select(CatalogoInventario)
            .join(Producto, Producto.id == CatalogoInventario.producto_id)
            .join(Categoria, Categoria.id == Producto.categoria_id)
            .join(Marca, Marca.id == Producto.marca_id)
            .where(
                CatalogoInventario.inventario_id == inventario_id,
                Producto.activo.is_(True),
                Categoria.activo.is_(True),
                Marca.activo.is_(True),
            )
        )
        return db.scalars(stmt).first()

    @staticmethod
    def lock_inventory_item(
        db: Session,
        inventario_id: UUID,
    ) -> InventarioItem | None:
        stmt = (
            select(InventarioItem)
            .where(InventarioItem.id == inventario_id)
            .with_for_update()
        )
        return db.scalars(stmt).first()

    @staticmethod
    def register_sale(
        db: Session,
        inventario_id: UUID,
        cantidad: int,
        precio_unitario: float,
        cliente: str,
        observacion: str = "Pedido realizado desde el catálogo",
    ) -> None:
        db.execute(
            text(
                """
                INSERT INTO movimientos_inventario (
                    inventario_item_id,
                    tipo,
                    cantidad,
                    precio_unitario,
                    cliente_o_proveedor,
                    observacion
                )
                VALUES (
                    :inventario_id,
                    'SALIDA_VENTA'::tipo_movimiento_enum,
                    :cantidad,
                    :precio_unitario,
                    :cliente,
                    :observacion
                )
                """
            ),
            {
                "inventario_id": inventario_id,
                "cantidad": cantidad,
                "precio_unitario": precio_unitario,
                "cliente": cliente,
                "observacion": observacion,
            },
        )

    @staticmethod
    def register_return(
        db: Session,
        inventario_id: UUID,
        cantidad: int,
        precio_unitario: float,
        cliente: str,
        observacion: str,
    ) -> None:
        db.execute(
            text(
                """
                INSERT INTO movimientos_inventario (
                    inventario_item_id,
                    tipo,
                    cantidad,
                    precio_unitario,
                    cliente_o_proveedor,
                    observacion
                )
                VALUES (
                    :inventario_id,
                    'DEVOLUCION_VENTA'::tipo_movimiento_enum,
                    :cantidad,
                    :precio_unitario,
                    :cliente,
                    :observacion
                )
                """
            ),
            {
                "inventario_id": inventario_id,
                "cantidad": cantidad,
                "precio_unitario": precio_unitario,
                "cliente": cliente,
                "observacion": observacion,
            },
        )

    @staticmethod
    def list_filtros(db: Session) -> tuple[list[str], list[str]]:
        cat_stmt = (
            select(CatalogoInventario.categoria)
            .join(Producto, Producto.id == CatalogoInventario.producto_id)
            .join(Categoria, Categoria.id == Producto.categoria_id)
            .join(Marca, Marca.id == Producto.marca_id)
            .where(
                Producto.activo.is_(True),
                Categoria.activo.is_(True),
                Marca.activo.is_(True),
            )
            .distinct()
            .order_by(CatalogoInventario.categoria.asc())
        )
        marca_stmt = (
            select(CatalogoInventario.marca)
            .join(Producto, Producto.id == CatalogoInventario.producto_id)
            .join(Categoria, Categoria.id == Producto.categoria_id)
            .join(Marca, Marca.id == Producto.marca_id)
            .where(
                Producto.activo.is_(True),
                Categoria.activo.is_(True),
                Marca.activo.is_(True),
            )
            .distinct()
            .order_by(CatalogoInventario.marca.asc())
        )
        categorias = [row for row in db.scalars(cat_stmt).all() if row]
        marcas = [row for row in db.scalars(marca_stmt).all() if row]
        return categorias, marcas

    @staticmethod
    def check_db_connection(db: Session) -> bool:
        db.execute(text("SELECT 1"))
        return True
