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
    Execute schema_licores.sql idempotently at startup only if the 'productos'
    table does not yet exist. Includes a short connection retry loop for Docker.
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
                        raw_conn.commit()
                        _db_initialized = True
                        logger.info("Tabla 'productos' detectada; se omite migración inicial.")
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
