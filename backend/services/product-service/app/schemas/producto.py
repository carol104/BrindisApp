from uuid import UUID

from pydantic import BaseModel, ConfigDict


class ProductoResumen(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    inventario_id: UUID
    producto_id: UUID
    sku: str | None = None
    producto: str
    categoria: str
    subcategoria: str | None = None
    marca: str
    pais_origen: str | None = None
    volumen_ml: int
    presentacion: str
    anejo_anos: int | None = None
    imagen_url: str | None = None
    estado_fiscal: str
    stock_actual: int
    precio_original: float = 0
    descuento_porcentaje: int = 0
    precio_publico: float


class ProductoDetalle(ProductoResumen):
    grado_alcoholico: float | None = None
    detalle_empaque: str | None = None
    precio_referencia_tienda: float | None = None
    precio_reventa_min: float
    precio_reventa_max: float
    margen_estimado_unidad: float


class FiltrosResponse(BaseModel):
    categorias: list[str]
    marcas: list[str]


class HealthResponse(BaseModel):
    status: str
    database: str
