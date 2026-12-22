from collections import defaultdict
from uuid import UUID

from sqlalchemy.orm import Session

from ..config import settings
from ..models import PedidoItem
from ..repositories import PedidoRepository, ProductoRepository
from ..schemas import PedidoCreate, PedidoOut, PedidoUpdate
from .pricing import discounted_price


class PedidoNotFoundError(Exception):
    """Raised when an order does not exist."""


class PedidoValidationError(Exception):
    """Raised when order items are invalid or exceed available stock."""


class PedidoService:
    """Business logic for submitting carts and managing delivery status."""

    def __init__(
        self,
        pedido_repo: PedidoRepository | None = None,
        producto_repo: ProductoRepository | None = None,
    ) -> None:
        self._pedido_repo = pedido_repo or PedidoRepository()
        self._producto_repo = producto_repo or ProductoRepository()

    def crear_pedido(self, db: Session, payload: PedidoCreate) -> PedidoOut:
        # Agrupar cantidades si viene el mismo inventario_id repetido
        cantidades_por_item: dict[UUID, int] = defaultdict(int)
        for item in payload.items:
            cantidades_por_item[item.inventario_id] += item.cantidad

        pedido_items: list[PedidoItem] = []
        salidas_stock: list[tuple[UUID, int, float]] = []
        total = 0.0
        usuario_id = str(payload.usuario_id or "1")
        usuario_nombre = f"Usuario {usuario_id}"

        for inventario_id, cantidad in sorted(
            cantidades_por_item.items(),
            key=lambda item: str(item[0]),
        ):
            inventory_item = self._producto_repo.lock_inventory_item(
                db,
                inventario_id,
            )
            if inventory_item is None:
                raise PedidoValidationError(
                    f"El producto '{inventario_id}' no existe en el catálogo."
                )

            catalogo_item = self._producto_repo.get_by_inventario_id(db, inventario_id)
            if catalogo_item is None:
                raise PedidoValidationError(
                    f"El producto '{inventario_id}' no existe en el catálogo."
                )
            if inventory_item.stock_actual < cantidad:
                raise PedidoValidationError(
                    f"Stock insuficiente para '{catalogo_item.producto}' "
                    f"(disponible: {inventory_item.stock_actual}, solicitado: {cantidad})."
                )

            precio_unitario = float(
                discounted_price(
                    catalogo_item.precio_publico,
                    settings.discount_percentage,
                )
            )
            subtotal = round(precio_unitario * cantidad, 2)
            total = round(total + subtotal, 2)

            pedido_items.append(
                PedidoItem(
                    inventario_item_id=catalogo_item.inventario_id,
                    producto_nombre=catalogo_item.producto,
                    marca=catalogo_item.marca,
                    presentacion=catalogo_item.presentacion,
                    cantidad=cantidad,
                    precio_unitario=precio_unitario,
                    subtotal=subtotal,
                )
            )
            salidas_stock.append((inventario_id, cantidad, precio_unitario))

        for inventario_id, cantidad, precio_unitario in salidas_stock:
            self._producto_repo.register_sale(
                db=db,
                inventario_id=inventario_id,
                cantidad=cantidad,
                precio_unitario=precio_unitario,
                cliente=payload.nombre_destinatario or usuario_nombre,
                observacion="Pedido realizado desde el catálogo",
            )

        pedido = self._pedido_repo.create_pedido(
            db=db,
            usuario_id=usuario_id,
            usuario_nombre=usuario_nombre,
            nombre_destinatario=payload.nombre_destinatario,
            items=pedido_items,
            total=total,
        )
        return PedidoOut.model_validate(pedido)

    def actualizar_pedido(
        self,
        db: Session,
        pedido_id: UUID,
        usuario_id: str | int,
        payload: PedidoUpdate,
    ) -> PedidoOut:
        pedido = self._pedido_repo.get_by_id(
            db=db,
            pedido_id=pedido_id,
            for_update=True,
        )
        if pedido is None or str(pedido.usuario_id) != str(usuario_id):
            raise PedidoNotFoundError(f"No se encontró el pedido '{pedido_id}'.")
        if pedido.estado != "PENDIENTE":
            raise PedidoValidationError(
                "Solo se pueden editar pedidos que todavía están pendientes."
            )

        old_items = list(pedido.items)
        old_items_by_id = {item.inventario_item_id: item for item in old_items}
        old_quantities: dict[UUID, int] = defaultdict(int)
        for item in old_items:
            old_quantities[item.inventario_item_id] += item.cantidad

        new_quantities: dict[UUID, int] = defaultdict(int)
        for item in payload.items:
            new_quantities[item.inventario_id] += item.cantidad

        catalog_by_id = {}
        all_inventory_ids = set(old_quantities) | set(new_quantities)
        for inventario_id in sorted(all_inventory_ids, key=str):
            inventory_item = self._producto_repo.lock_inventory_item(
                db,
                inventario_id,
            )
            if inventory_item is None:
                raise PedidoValidationError(
                    f"El producto '{inventario_id}' ya no existe en el inventario."
                )
            cantidad_nueva = new_quantities.get(inventario_id, 0)
            if cantidad_nueva:
                stock_disponible = (
                    inventory_item.stock_actual
                    + old_quantities.get(inventario_id, 0)
                )
                if stock_disponible < cantidad_nueva:
                    old_item = old_items_by_id.get(inventario_id)
                    nombre = old_item.producto_nombre if old_item else str(inventario_id)
                    raise PedidoValidationError(
                        f"Stock insuficiente para '{nombre}' "
                        f"(disponible: {stock_disponible}, solicitado: {cantidad_nueva})."
                    )

                if inventario_id not in old_items_by_id:
                    catalog_item = self._producto_repo.get_by_inventario_id(
                        db,
                        inventario_id,
                    )
                    if catalog_item is None:
                        raise PedidoValidationError(
                            f"El producto '{inventario_id}' no está disponible en el catálogo."
                        )
                    catalog_by_id[inventario_id] = catalog_item

        updated_items: list[PedidoItem] = []
        total = 0.0
        prices_by_id: dict[UUID, float] = {}
        for inventario_id, cantidad in sorted(new_quantities.items(), key=lambda item: str(item[0])):
            old_item = old_items_by_id.get(inventario_id)
            if old_item:
                producto_nombre = old_item.producto_nombre
                marca = old_item.marca
                presentacion = old_item.presentacion
                precio_unitario = float(old_item.precio_unitario)
            else:
                catalog_item = catalog_by_id[inventario_id]
                producto_nombre = catalog_item.producto
                marca = catalog_item.marca
                presentacion = catalog_item.presentacion
                precio_unitario = float(
                    discounted_price(
                        catalog_item.precio_publico,
                        settings.discount_percentage,
                    )
                )

            subtotal = round(precio_unitario * cantidad, 2)
            total = round(total + subtotal, 2)
            prices_by_id[inventario_id] = precio_unitario
            updated_items.append(
                PedidoItem(
                    inventario_item_id=inventario_id,
                    producto_nombre=producto_nombre,
                    marca=marca,
                    presentacion=presentacion,
                    cantidad=cantidad,
                    precio_unitario=precio_unitario,
                    subtotal=subtotal,
                )
            )

        cliente = payload.nombre_destinatario or pedido.usuario_nombre
        for inventario_id in sorted(all_inventory_ids, key=str):
            diferencia = (
                new_quantities.get(inventario_id, 0)
                - old_quantities.get(inventario_id, 0)
            )
            if diferencia < 0:
                old_item = old_items_by_id[inventario_id]
                self._producto_repo.register_return(
                    db=db,
                    inventario_id=inventario_id,
                    cantidad=-diferencia,
                    precio_unitario=float(old_item.precio_unitario),
                    cliente=cliente,
                    observacion=f"Stock liberado al editar el pedido {pedido.id}",
                )
            elif diferencia > 0:
                self._producto_repo.register_sale(
                    db=db,
                    inventario_id=inventario_id,
                    cantidad=diferencia,
                    precio_unitario=prices_by_id[inventario_id],
                    cliente=cliente,
                    observacion=f"Stock reservado al editar el pedido {pedido.id}",
                )

        pedido.nombre_destinatario = payload.nombre_destinatario
        pedido.items = updated_items
        pedido.total = total
        return PedidoOut.model_validate(self._pedido_repo.save(db, pedido))

    def cancelar_pedido(
        self,
        db: Session,
        pedido_id: UUID,
        usuario_id: str | int,
    ) -> PedidoOut:
        pedido = self._pedido_repo.get_by_id(
            db=db,
            pedido_id=pedido_id,
            for_update=True,
        )
        if pedido is None or str(pedido.usuario_id) != str(usuario_id):
            raise PedidoNotFoundError(f"No se encontró el pedido '{pedido_id}'.")
        if pedido.estado != "PENDIENTE":
            raise PedidoValidationError(
                "Solo se pueden cancelar pedidos que todavía están pendientes."
            )

        items = list(pedido.items)
        for item in sorted(items, key=lambda order_item: str(order_item.inventario_item_id)):
            if self._producto_repo.lock_inventory_item(
                db,
                item.inventario_item_id,
            ) is None:
                raise PedidoValidationError(
                    f"El producto '{item.producto_nombre}' ya no existe en el inventario."
                )

        cliente = pedido.nombre_destinatario or pedido.usuario_nombre
        for item in items:
            self._producto_repo.register_return(
                db=db,
                inventario_id=item.inventario_item_id,
                cantidad=item.cantidad,
                precio_unitario=float(item.precio_unitario),
                cliente=cliente,
                observacion=f"Stock liberado por cancelación del pedido {pedido.id}",
            )

        pedido.estado = "CANCELADO"
        return PedidoOut.model_validate(self._pedido_repo.save(db, pedido))

    def listar_pedidos(
        self,
        db: Session,
        estado: str | None = None,
        usuario_id: str | int | None = None,
    ) -> list[PedidoOut]:
        normalized = estado.strip().upper() if estado and estado.strip() else None
        if normalized and normalized not in ("PENDIENTE", "ENTREGADO", "CANCELADO"):
            raise PedidoValidationError(
                "Estado inválido. Valores permitidos: PENDIENTE, ENTREGADO, CANCELADO."
            )
        pedidos = self._pedido_repo.list_pedidos(
            db=db,
            estado=normalized,
            usuario_id=str(usuario_id) if usuario_id is not None else None,
        )
        return [PedidoOut.model_validate(p) for p in pedidos]

    def actualizar_estado(
        self,
        db: Session,
        pedido_id: UUID,
        estado: str,
    ) -> PedidoOut:
        pedido = self._pedido_repo.get_by_id(
            db=db,
            pedido_id=pedido_id,
            for_update=True,
        )
        if pedido is None:
            raise PedidoNotFoundError(f"No se encontró el pedido '{pedido_id}'.")
        if pedido.estado == "CANCELADO":
            raise PedidoValidationError(
                "No se puede cambiar el estado de un pedido cancelado."
            )
        updated = self._pedido_repo.update_estado(db=db, pedido=pedido, estado=estado)
        return PedidoOut.model_validate(updated)
