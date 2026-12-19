from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..models import Pedido, PedidoItem


class PedidoRepository:
    """Data access layer for submitted customer carts / orders."""

    @staticmethod
    def create_pedido(
        db: Session,
        usuario_id: int,
        usuario_nombre: str,
        nombre_destinatario: str | None,
        items: list[PedidoItem],
        total: float,
    ) -> Pedido:
        pedido = Pedido(
            usuario_id=usuario_id,
            usuario_nombre=usuario_nombre,
            nombre_destinatario=nombre_destinatario,
            estado="PENDIENTE",
            total=total,
            items=items,
        )
        db.add(pedido)
        db.commit()
        db.refresh(pedido)
        return PedidoRepository.get_by_id(db, pedido.id) or pedido

    @staticmethod
    def save(db: Session, pedido: Pedido) -> Pedido:
        db.commit()
        db.refresh(pedido)
        return PedidoRepository.get_by_id(db, pedido.id) or pedido

    @staticmethod
    def list_pedidos(
        db: Session,
        estado: str | None = None,
        usuario_id: int | None = None,
    ) -> list[Pedido]:
        stmt = select(Pedido).options(selectinload(Pedido.items))
        if estado:
            stmt = stmt.where(Pedido.estado == estado)
        if usuario_id is not None:
            stmt = stmt.where(Pedido.usuario_id == usuario_id)
        stmt = stmt.order_by(Pedido.creado_en.desc())
        return list(db.scalars(stmt).all())

    @staticmethod
    def get_by_id(
        db: Session,
        pedido_id: UUID,
        for_update: bool = False,
    ) -> Pedido | None:
        stmt = (
            select(Pedido)
            .options(selectinload(Pedido.items))
            .where(Pedido.id == pedido_id)
        )
        if for_update:
            stmt = stmt.with_for_update()
        return db.scalars(stmt).first()

    @staticmethod
    def update_estado(db: Session, pedido: Pedido, estado: str) -> Pedido:
        pedido.estado = estado
        pedido.actualizado_en = func.now()
        db.commit()
        db.refresh(pedido)
        return PedidoRepository.get_by_id(db, pedido.id) or pedido
