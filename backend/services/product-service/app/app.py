from contextlib import asynccontextmanager
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from .config import settings
from .database import ensure_database_initialized, get_db
from .schemas import (
    AdminCatalogoOpciones,
    AdminCategoriaCreate,
    AdminCategoriaOut,
    AdminCategoriaUpdate,
    AdminLoginRequest,
    AdminLoginResponse,
    AdminProductoInput,
    AdminProductoOut,
    FiltrosResponse,
    HealthResponse,
    PedidoCreate,
    PedidoEstadoUpdate,
    PedidoOut,
    PedidoUpdate,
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
from .services.admin_catalog_service import (
    AdminCatalogConflictError,
    AdminCatalogNotFoundError,
    AdminCatalogService,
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
_admin_catalog_service = AdminCatalogService()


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
    x_customer_id: str | None = Header(default=None, alias="X-Customer-Id"),
) -> PedidoOut:
    try:
        customer_id = x_customer_id.strip() if x_customer_id else "1"
        customer_payload = payload.model_copy(update={"usuario_id": customer_id})
        return _pedido_service.crear_pedido(db=db, payload=customer_payload)
    except PedidoValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.get(
    "/pedidos/mis-pedidos",
    response_model=list[PedidoOut],
    tags=["Pedidos"],
)
def listar_mis_pedidos(
    db: Session = Depends(get_db),
    x_customer_id: str | None = Header(default=None, alias="X-Customer-Id"),
) -> list[PedidoOut]:
    customer_id = x_customer_id.strip() if x_customer_id else "1"
    return _pedido_service.listar_pedidos(db=db, usuario_id=customer_id)


@router.put(
    "/pedidos/{pedido_id}",
    response_model=PedidoOut,
    tags=["Pedidos"],
)
def actualizar_mi_pedido(
    pedido_id: UUID,
    payload: PedidoUpdate,
    db: Session = Depends(get_db),
    x_customer_id: str | None = Header(default=None, alias="X-Customer-Id"),
) -> PedidoOut:
    try:
        customer_id = x_customer_id.strip() if x_customer_id else "1"
        return _pedido_service.actualizar_pedido(
            db=db,
            pedido_id=pedido_id,
            usuario_id=customer_id,
            payload=payload,
        )
    except PedidoNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except PedidoValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.delete(
    "/pedidos/{pedido_id}",
    response_model=PedidoOut,
    tags=["Pedidos"],
)
def cancelar_mi_pedido(
    pedido_id: UUID,
    db: Session = Depends(get_db),
    x_customer_id: str | None = Header(default=None, alias="X-Customer-Id"),
) -> PedidoOut:
    try:
        customer_id = x_customer_id.strip() if x_customer_id else "1"
        return _pedido_service.cancelar_pedido(
            db=db,
            pedido_id=pedido_id,
            usuario_id=customer_id,
        )
    except PedidoNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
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
    estado: str | None = Query(
        default=None,
        description="PENDIENTE, ENTREGADO o CANCELADO",
    ),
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
    except PedidoValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.get(
    "/admin/catalogo/opciones",
    response_model=AdminCatalogoOpciones,
    tags=["Administración"],
    dependencies=[Depends(require_admin)],
)
def obtener_opciones_catalogo_admin(
    db: Session = Depends(get_db),
) -> AdminCatalogoOpciones:
    return _admin_catalog_service.list_options(db)


@router.get(
    "/admin/categorias",
    response_model=list[AdminCategoriaOut],
    tags=["Administración"],
    dependencies=[Depends(require_admin)],
)
def listar_categorias_admin(
    db: Session = Depends(get_db),
) -> list[AdminCategoriaOut]:
    return _admin_catalog_service.list_categories(db)


@router.post(
    "/admin/categorias",
    response_model=AdminCategoriaOut,
    status_code=status.HTTP_201_CREATED,
    tags=["Administración"],
    dependencies=[Depends(require_admin)],
)
def crear_categoria_admin(
    payload: AdminCategoriaCreate,
    db: Session = Depends(get_db),
) -> AdminCategoriaOut:
    try:
        return _admin_catalog_service.create_category(db, payload)
    except AdminCatalogConflictError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc


@router.put(
    "/admin/categorias/{categoria_id}",
    response_model=AdminCategoriaOut,
    tags=["Administración"],
    dependencies=[Depends(require_admin)],
)
def actualizar_categoria_admin(
    categoria_id: int,
    payload: AdminCategoriaUpdate,
    db: Session = Depends(get_db),
) -> AdminCategoriaOut:
    try:
        return _admin_catalog_service.update_category(db, categoria_id, payload)
    except AdminCatalogNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except AdminCatalogConflictError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc


@router.get(
    "/admin/productos",
    response_model=list[AdminProductoOut],
    tags=["Administración"],
    dependencies=[Depends(require_admin)],
)
def listar_productos_admin(
    db: Session = Depends(get_db),
) -> list[AdminProductoOut]:
    return _admin_catalog_service.list_products(db)


@router.post(
    "/admin/productos",
    response_model=AdminProductoOut,
    status_code=status.HTTP_201_CREATED,
    tags=["Administración"],
    dependencies=[Depends(require_admin)],
)
def crear_producto_admin(
    payload: AdminProductoInput,
    db: Session = Depends(get_db),
) -> AdminProductoOut:
    try:
        return _admin_catalog_service.create_product(db, payload)
    except AdminCatalogNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except AdminCatalogConflictError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc


@router.put(
    "/admin/productos/{inventario_id}",
    response_model=AdminProductoOut,
    tags=["Administración"],
    dependencies=[Depends(require_admin)],
)
def actualizar_producto_admin(
    inventario_id: UUID,
    payload: AdminProductoInput,
    db: Session = Depends(get_db),
) -> AdminProductoOut:
    try:
        return _admin_catalog_service.update_product(db, inventario_id, payload)
    except AdminCatalogNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except AdminCatalogConflictError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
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
