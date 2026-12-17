from typing import TypeVar
from uuid import UUID

from sqlalchemy.orm import Session

from ..config import settings
from ..repositories import ProductoRepository
from ..schemas import (
    FiltrosResponse,
    HealthResponse,
    ProductoDetalle,
    ProductoResumen,
)
from .pricing import discounted_price

ProductModel = TypeVar("ProductModel", bound=ProductoResumen)


class ProductoNotFoundError(Exception):
    """Raised when an inventory item does not exist in vw_catalogo_inventario."""


def _normalize_filter(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


class ProductoService:
    """Business logic for liquor catalog queries and filters."""

    def __init__(self, repository: ProductoRepository | None = None) -> None:
        self._repository = repository or ProductoRepository()

    def listar_productos(
        self,
        db: Session,
        q: str | None = None,
        categoria: str | None = None,
        marca: str | None = None,
    ) -> list[ProductoResumen]:
        rows = self._repository.list_productos(
            db=db,
            q=_normalize_filter(q),
            categoria=_normalize_filter(categoria),
            marca=_normalize_filter(marca),
        )
        return [self._with_discount(ProductoResumen.model_validate(row)) for row in rows]

    def obtener_producto(self, db: Session, inventario_id: UUID) -> ProductoDetalle:
        row = self._repository.get_by_inventario_id(db=db, inventario_id=inventario_id)
        if row is None:
            raise ProductoNotFoundError(
                f"No se encontró el producto con inventario_id '{inventario_id}'."
            )
        return self._with_discount(ProductoDetalle.model_validate(row))

    @staticmethod
    def _with_discount(product: ProductModel) -> ProductModel:
        original_price = product.precio_publico
        final_price = discounted_price(
            original_price,
            settings.discount_percentage,
        )
        return product.model_copy(
            update={
                "precio_original": original_price,
                "descuento_porcentaje": settings.discount_percentage,
                "precio_publico": float(final_price),
            }
        )

    def obtener_filtros(self, db: Session) -> FiltrosResponse:
        categorias, marcas = self._repository.list_filtros(db=db)
        return FiltrosResponse(categorias=categorias, marcas=marcas)

    def verificar_salud(self, db: Session) -> HealthResponse:
        self._repository.check_db_connection(db=db)
        return HealthResponse(status="ok", database="connected")
