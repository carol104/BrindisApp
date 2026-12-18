from collections import defaultdict
from uuid import UUID

from sqlalchemy.orm import Session

from ..config import settings
from ..models import PedidoItem
from ..repositories import PedidoRepository, ProductoRepository
from ..schemas import PedidoCreate, PedidoOut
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
        usuario_id = payload.usuario_id or 1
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
                cliente=usuario_nombre,
            )

        pedido = self._pedido_repo.create_pedido(
            db=db,
            usuario_id=usuario_id,
            usuario_nombre=usuario_nombre,
            items=pedido_items,
            total=total,
        )
        return PedidoOut.model_validate(pedido)

    def listar_pedidos(
        self,
        db: Session,
        estado: str | None = None,
        usuario_id: int | None = None,
    ) -> list[PedidoOut]:
        normalized = estado.strip().upper() if estado and estado.strip() else None
        if normalized and normalized not in ("PENDIENTE", "ENTREGADO"):
            raise PedidoValidationError(
                "Estado inválido. Valores permitidos: PENDIENTE, ENTREGADO."
            )
        pedidos = self._pedido_repo.list_pedidos(
            db=db,
            estado=normalized,
            usuario_id=usuario_id,
        )
        return [PedidoOut.model_validate(p) for p in pedidos]

    def actualizar_estado(
        self,
        db: Session,
        pedido_id: UUID,
        estado: str,
    ) -> PedidoOut:
        pedido = self._pedido_repo.get_by_id(db=db, pedido_id=pedido_id)
        if pedido is None:
            raise PedidoNotFoundError(f"No se encontró el pedido '{pedido_id}'.")
        updated = self._pedido_repo.update_estado(db=db, pedido=pedido, estado=estado)
        return PedidoOut.model_validate(updated)
