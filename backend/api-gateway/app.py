from pathlib import Path
import sys

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

_PRODUCT_SERVICE_DIR = (
    Path(__file__).resolve().parent.parent / "services" / "product-service"
)
if str(_PRODUCT_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(_PRODUCT_SERVICE_DIR))

from app.app import lifespan, router as product_router  # noqa: E402
from app.config import settings  # noqa: E402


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
