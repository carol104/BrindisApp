from uuid import UUID

from sqlalchemy.orm import Session

from ..repositories import ProductoRepository
from ..schemas import (
    FiltrosResponse,
    HealthResponse,
    ProductoDetalle,
    ProductoResumen,
)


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
        return [ProductoResumen.model_validate(row) for row in rows]

    def obtener_producto(self, db: Session, inventario_id: UUID) -> ProductoDetalle:
        row = self._repository.get_by_inventario_id(db=db, inventario_id=inventario_id)
        if row is None:
            raise ProductoNotFoundError(
                f"No se encontró el producto con inventario_id '{inventario_id}'."
            )
        return ProductoDetalle.model_validate(row)

    def obtener_filtros(self, db: Session) -> FiltrosResponse:
        categorias, marcas = self._repository.list_filtros(db=db)
        return FiltrosResponse(categorias=categorias, marcas=marcas)

    def verificar_salud(self, db: Session) -> HealthResponse:
        self._repository.check_db_connection(db=db)
        return HealthResponse(status="ok", database="connected")
