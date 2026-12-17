from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


EstadoPedido = Literal["PENDIENTE", "ENTREGADO"]


class PedidoItemCreate(BaseModel):
    inventario_id: UUID
    cantidad: int = Field(gt=0)


class PedidoCreate(BaseModel):
    usuario_id: int = Field(default=1, ge=1)
    items: list[PedidoItemCreate] = Field(min_length=1)


class PedidoEstadoUpdate(BaseModel):
    estado: EstadoPedido


class PedidoItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    inventario_item_id: UUID
    producto_nombre: str
    marca: str
    presentacion: str
    cantidad: int
    precio_unitario: float
    subtotal: float


class PedidoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    usuario_id: int
    usuario_nombre: str
    estado: EstadoPedido
    total: float
    creado_en: datetime
    actualizado_en: datetime
    items: list[PedidoItemOut]
