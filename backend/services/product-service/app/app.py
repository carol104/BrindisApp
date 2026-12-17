from contextlib import asynccontextmanager
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from .config import settings
from .database import ensure_database_initialized, get_db
from .schemas import (
    FiltrosResponse,
    HealthResponse,
    ProductoDetalle,
    ProductoResumen,
)
from .services import ProductoNotFoundError, ProductoService

router = APIRouter(prefix="/api", tags=["Catalogo"])
_producto_service = ProductoService()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_database_initialized()
    yield


@router.get("/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    try:
        return _producto_service.verificar_salud(db)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Database unavailable: {exc}",
        ) from exc


@router.get("/productos", response_model=list[ProductoResumen])
def listar_productos(
    q: str | None = Query(default=None, description="Búsqueda por nombre, marca o SKU"),
    categoria: str | None = Query(default=None, description="Filtrar por categoría"),
    marca: str | None = Query(default=None, description="Filtrar por marca"),
    db: Session = Depends(get_db),
) -> list[ProductoResumen]:
    return _producto_service.listar_productos(
        db=db,
        q=q,
        categoria=categoria,
        marca=marca,
    )


@router.get("/productos/{inventario_id}", response_model=ProductoDetalle)
def obtener_producto(
    inventario_id: UUID,
    db: Session = Depends(get_db),
) -> ProductoDetalle:
    try:
        return _producto_service.obtener_producto(db=db, inventario_id=inventario_id)
    except ProductoNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc


@router.get("/filtros", response_model=FiltrosResponse)
def obtener_filtros(db: Session = Depends(get_db)) -> FiltrosResponse:
    return _producto_service.obtener_filtros(db=db)


def create_app() -> FastAPI:
    application = FastAPI(
        title=settings.app_title,
        version=settings.app_version,
        lifespan=lifespan,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    application.include_router(router)

    @application.get("/", tags=["Root"])
    def root() -> dict[str, str]:
        return {
            "service": settings.app_title,
            "version": settings.app_version,
            "health": "/api/health",
        }

    return application


app = create_app()
