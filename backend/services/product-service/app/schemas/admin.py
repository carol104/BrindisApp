from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


class AdminLoginRequest(BaseModel):
    username: str = Field(min_length=1)
    password: str = Field(min_length=1)


class AdminLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class AdminCategoriaCreate(BaseModel):
    nombre: str = Field(min_length=1, max_length=80)
    descripcion: str | None = None

    @field_validator("nombre")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("El nombre de la categoría no puede estar vacío.")
        return normalized


class AdminCategoriaUpdate(AdminCategoriaCreate):
    activo: bool


class AdminCategoriaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    descripcion: str | None
    activo: bool
    creado_en: datetime


class AdminMarcaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str


class AdminPresentacionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    volumen_ml: int
    etiqueta: str


class AdminCatalogoOpciones(BaseModel):
    categorias: list[AdminCategoriaOut]
    marcas: list[AdminMarcaOut]
    presentaciones: list[AdminPresentacionOut]


class AdminProductoInput(BaseModel):
    sku: str | None = Field(default=None, max_length=50)
    producto: str = Field(min_length=1, max_length=180)
    categoria_id: int = Field(gt=0)
    subcategoria_id: int | None = Field(default=None, gt=0)
    marca_id: int = Field(gt=0)
    presentacion_id: int = Field(gt=0)
    anejo_anos: int | None = Field(default=None, ge=0, le=32767)
    grado_alcoholico: Decimal | None = Field(default=None, ge=0, le=100)
    es_pack: bool = False
    detalle_empaque: str | None = Field(default=None, max_length=150)
    imagen_url: str | None = None
    estado_fiscal: Literal[
        "TIMBRE_SENAE",
        "TIMBRE_SRI_SIMAR",
        "CONTROL_ECUADOR",
        "SIN_TIMBRE_DUTY_FREE",
        "NO_APLICA",
    ]
    ubicacion: str | None = Field(default="Bodega Principal", max_length=100)
    stock_actual: int = Field(ge=0)
    stock_minimo: int = Field(default=1, ge=0)
    costo_compra_unitario: Decimal = Field(ge=0)
    precio_referencia_tienda: Decimal | None = Field(default=None, ge=0)
    precio_reventa_min: Decimal = Field(ge=0)
    precio_reventa_max: Decimal = Field(ge=0)
    precio_venta_fijo: Decimal | None = Field(default=None, ge=0)
    notas: str | None = None
    activo: bool = True

    @field_validator("producto")
    @classmethod
    def normalize_product_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("El nombre del producto no puede estar vacío.")
        return normalized

    @model_validator(mode="after")
    def validate_price_range(self) -> "AdminProductoInput":
        if self.precio_reventa_max < self.precio_reventa_min:
            raise ValueError("El precio máximo debe ser mayor o igual al mínimo.")
        return self


class AdminProductoOut(BaseModel):
    inventario_id: UUID
    producto_id: UUID
    sku: str | None
    producto: str
    categoria_id: int
    categoria: str
    subcategoria_id: int | None
    subcategoria: str | None
    marca_id: int
    marca: str
    presentacion_id: int
    presentacion: str
    volumen_ml: int
    anejo_anos: int | None
    grado_alcoholico: float | None
    es_pack: bool
    detalle_empaque: str | None
    imagen_url: str | None
    estado_fiscal: str
    ubicacion: str | None
    stock_actual: int
    stock_minimo: int
    costo_compra_unitario: float
    precio_referencia_tienda: float | None
    precio_reventa_min: float
    precio_reventa_max: float
    precio_venta_fijo: float | None
    notas: str | None
    activo: bool
