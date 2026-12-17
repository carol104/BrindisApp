from contextlib import asynccontextmanager
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from .config import settings
from .database import ensure_database_initialized, get_db
from .schemas import (
    AdminLoginRequest,
    AdminLoginResponse,
    FiltrosResponse,
    HealthResponse,
    PedidoCreate,
    PedidoEstadoUpdate,
    PedidoOut,
    ProductoDetalle,
    ProductoResumen,
)
from .services import (
    PedidoNotFoundError,
    PedidoService,
    PedidoValidationError,
    ProductoNotFoundError,
    ProductoService,
)
from .services.admin_auth import (
    ADMIN_TOKEN_TTL_SECONDS,
    authenticate_admin,
    create_admin_token,
    require_admin,
)

router = APIRouter(prefix="/api", tags=["Catalogo"])
_producto_service = ProductoService()
_pedido_service = PedidoService()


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


@router.post(
    "/admin/login",
    response_model=AdminLoginResponse,
    tags=["Administración"],
)
def iniciar_sesion_admin(payload: AdminLoginRequest) -> AdminLoginResponse:
    if not authenticate_admin(payload.username, payload.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario o contraseña incorrectos.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return AdminLoginResponse(
        access_token=create_admin_token(),
        expires_in=ADMIN_TOKEN_TTL_SECONDS,
    )


@router.post(
    "/pedidos",
    response_model=PedidoOut,
    status_code=status.HTTP_201_CREATED,
    tags=["Pedidos"],
)
def crear_pedido(
    payload: PedidoCreate,
    db: Session = Depends(get_db),
) -> PedidoOut:
    try:
        return _pedido_service.crear_pedido(db=db, payload=payload)
    except PedidoValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.get(
    "/pedidos",
    response_model=list[PedidoOut],
    tags=["Pedidos"],
    dependencies=[Depends(require_admin)],
)
def listar_pedidos(
    estado: str | None = Query(default=None, description="PENDIENTE o ENTREGADO"),
    db: Session = Depends(get_db),
) -> list[PedidoOut]:
    try:
        return _pedido_service.listar_pedidos(db=db, estado=estado)
    except PedidoValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.patch(
    "/pedidos/{pedido_id}/estado",
    response_model=PedidoOut,
    tags=["Pedidos"],
    dependencies=[Depends(require_admin)],
)
def actualizar_estado_pedido(
    pedido_id: UUID,
    payload: PedidoEstadoUpdate,
    db: Session = Depends(get_db),
) -> PedidoOut:
    try:
        return _pedido_service.actualizar_estado(
            db=db,
            pedido_id=pedido_id,
            estado=payload.estado,
        )
    except PedidoNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc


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
