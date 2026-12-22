from collections.abc import Generator
import logging
import os
from pathlib import Path
import threading
import time

from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, declarative_base, sessionmaker
from sqlalchemy.pool import NullPool

from ..config import settings

logger = logging.getLogger(__name__)

SCHEMA_FILE = Path(__file__).resolve().parent / "schema_licores.sql"
MIGRATION_LOCK_ID = 72839104
IS_SERVERLESS = bool(os.getenv("VERCEL"))

PEDIDOS_ENUM_MIGRATION_SQL = """
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'pedido_estado_enum') THEN
        CREATE TYPE pedido_estado_enum AS ENUM ('PENDIENTE', 'ENTREGADO', 'CANCELADO');
    ELSE
        ALTER TYPE pedido_estado_enum ADD VALUE IF NOT EXISTS 'CANCELADO';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipo_movimiento_enum') THEN
        CREATE TYPE tipo_movimiento_enum AS ENUM (
            'ENTRADA_COMPRA',
            'SALIDA_VENTA',
            'AJUSTE_INVENTARIO',
            'MERMA_ROTURA',
            'DEVOLUCION_VENTA'
        );
    ELSE
        ALTER TYPE tipo_movimiento_enum ADD VALUE IF NOT EXISTS 'DEVOLUCION_VENTA';
    END IF;
END $$;
"""

PEDIDOS_MIGRATION_SQL = """
CREATE TABLE IF NOT EXISTS pedidos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    usuario_id VARCHAR(128) NOT NULL DEFAULT '1',
    usuario_nombre VARCHAR(100) NOT NULL DEFAULT 'Usuario 1',
    nombre_destinatario VARCHAR(120),
    estado pedido_estado_enum NOT NULL DEFAULT 'PENDIENTE',
    total NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE pedidos
    ALTER COLUMN usuario_id TYPE VARCHAR(128)
    USING usuario_id::text;

ALTER TABLE pedidos
    ADD COLUMN IF NOT EXISTS nombre_destinatario VARCHAR(120);

CREATE TABLE IF NOT EXISTS pedido_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    inventario_item_id UUID NOT NULL REFERENCES inventario_items(id) ON DELETE RESTRICT,
    producto_nombre VARCHAR(180) NOT NULL,
    marca VARCHAR(100) NOT NULL,
    presentacion VARCHAR(40) NOT NULL,
    cantidad INT NOT NULL CHECK (cantidad > 0),
    precio_unitario NUMERIC(10,2) NOT NULL,
    subtotal NUMERIC(10,2) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pedidos_estado ON pedidos(estado);
CREATE INDEX IF NOT EXISTS idx_pedidos_creado_en ON pedidos(creado_en DESC);

CREATE OR REPLACE FUNCTION actualizar_stock_inventario()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.tipo IN ('ENTRADA_COMPRA', 'DEVOLUCION_VENTA') THEN
        UPDATE inventario_items
        SET stock_actual = stock_actual + NEW.cantidad,
            actualizado_en = NOW()
        WHERE id = NEW.inventario_item_id;
    ELSIF NEW.tipo IN ('SALIDA_VENTA', 'MERMA_ROTURA') THEN
        UPDATE inventario_items
        SET stock_actual = stock_actual - NEW.cantidad,
            actualizado_en = NOW()
        WHERE id = NEW.inventario_item_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
"""

_init_lock = threading.Lock()
_db_initialized = False

engine = (
    create_engine(settings.database_url, poolclass=NullPool)
    if IS_SERVERLESS
    else create_engine(settings.database_url, pool_pre_ping=True)
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """Yield a transactional SQLAlchemy session per request."""
    if not _db_initialized:
        ensure_database_initialized()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_database_initialized(
    max_attempts: int | None = None,
    retry_delay_s: float | None = None,
) -> None:
    """
    Ensure the base schema exists and apply idempotent order migrations.
    Includes a short connection retry loop for Docker.
    """
    global _db_initialized
    if _db_initialized:
        return

    with _init_lock:
        if _db_initialized:
            return

        if max_attempts is None:
            max_attempts = 2 if IS_SERVERLESS else 12
        if retry_delay_s is None:
            retry_delay_s = 0.5 if IS_SERVERLESS else 1.5
        if not SCHEMA_FILE.exists():
            raise FileNotFoundError(f"No se encontró el archivo de migración: {SCHEMA_FILE}")

        last_error: Exception | None = None
        for attempt in range(1, max_attempts + 1):
            raw_conn = None
            try:
                raw_conn = engine.raw_connection()
                with raw_conn.cursor() as cursor:
                    cursor.execute("SELECT pg_advisory_xact_lock(%s);", (MIGRATION_LOCK_ID,))
                    cursor.execute("SELECT to_regclass('public.productos');")
                    row = cursor.fetchone()
                    table_exists = row is not None and row[0] is not None

                    if table_exists:
                        logger.info("Verificando esquema y migraciones de pedidos...")
                        cursor.execute(PEDIDOS_ENUM_MIGRATION_SQL)
                        raw_conn.commit()
                        cursor.execute("SELECT pg_advisory_xact_lock(%s);", (MIGRATION_LOCK_ID,))
                        cursor.execute(PEDIDOS_MIGRATION_SQL)
                        raw_conn.commit()
                        _db_initialized = True
                        logger.info("Tabla 'productos' detectada; migración verificada.")
                        return

                    logger.info("Tabla 'productos' no existe. Ejecutando %s...", SCHEMA_FILE.name)
                    sql_script = SCHEMA_FILE.read_text(encoding="utf-8")
                    cursor.execute(sql_script)
                raw_conn.commit()
                _db_initialized = True
                logger.info("Migración y seed ejecutados correctamente.")
                return
            except OperationalError as exc:
                last_error = exc
                if raw_conn is not None:
                    raw_conn.rollback()
                logger.warning(
                    "Base de datos no disponible (intento %s/%s): %s",
                    attempt,
                    max_attempts,
                    exc,
                )
                if attempt < max_attempts:
                    time.sleep(retry_delay_s)
            except Exception:
                if raw_conn is not None:
                    raw_conn.rollback()
                raise
            finally:
                if raw_conn is not None:
                    raw_conn.close()

        if last_error is not None:
            raise last_error
