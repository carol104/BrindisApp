from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


EstadoPedido = Literal["PENDIENTE", "ENTREGADO", "CANCELADO"]
EstadoPedidoAdmin = Literal["PENDIENTE", "ENTREGADO"]


class PedidoItemCreate(BaseModel):
    inventario_id: UUID
    cantidad: int = Field(gt=0)


class PedidoCreate(BaseModel):
    usuario_id: str | int = Field(default="1")
    nombre_destinatario: str | None = Field(default=None, max_length=120)
    items: list[PedidoItemCreate] = Field(min_length=1)

    @field_validator("nombre_destinatario")
    @classmethod
    def normalize_recipient(cls, value: str | None) -> str | None:
        normalized = value.strip() if value else ""
        return normalized or None


class PedidoUpdate(BaseModel):
    nombre_destinatario: str | None = Field(default=None, max_length=120)
    items: list[PedidoItemCreate] = Field(min_length=1)

    @field_validator("nombre_destinatario")
    @classmethod
    def normalize_recipient(cls, value: str | None) -> str | None:
        normalized = value.strip() if value else ""
        return normalized or None


class PedidoEstadoUpdate(BaseModel):
    estado: EstadoPedidoAdmin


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
    usuario_id: str
    usuario_nombre: str
    nombre_destinatario: str | None
    estado: EstadoPedido
    total: float
    creado_en: datetime
    actualizado_en: datetime
    items: list[PedidoItemOut]
