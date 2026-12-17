from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sys

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

_PRODUCT_SERVICE_APP_DIR = (
    Path(__file__).resolve().parent.parent / "services" / "product-service" / "app"
)
_PKG_NAME = "product_service_app"

if _PKG_NAME not in sys.modules:
    _pkg_spec = spec_from_file_location(
        _PKG_NAME,
        _PRODUCT_SERVICE_APP_DIR / "__init__.py",
        submodule_search_locations=[str(_PRODUCT_SERVICE_APP_DIR)],
    )
    if _pkg_spec is None or _pkg_spec.loader is None:
        raise RuntimeError(f"No se pudo cargar {_PRODUCT_SERVICE_APP_DIR}")
    _pkg_mod = module_from_spec(_pkg_spec)
    sys.modules[_PKG_NAME] = _pkg_mod
    _pkg_spec.loader.exec_module(_pkg_mod)

from product_service_app.app import lifespan, router as product_router  # noqa: E402
from product_service_app.config import settings  # noqa: E402


def create_gateway_app() -> FastAPI:
    """API Gateway entrypoint routing catalog traffic to product-service."""
    gateway = FastAPI(
        title="AppWhisky - API Gateway",
        version=settings.app_version,
        lifespan=lifespan,
    )
    gateway.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    gateway.include_router(product_router)

    @gateway.get("/", tags=["Root"])
    def root() -> dict[str, str]:
        return {
            "service": "AppWhisky - API Gateway",
            "version": settings.app_version,
            "health": "/api/health",
        }

    return gateway


app = create_gateway_app()
