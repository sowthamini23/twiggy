from collections.abc import Generator
from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session

from backend.app.config import get_settings

Base = declarative_base()

_engine = None
_SessionLocal = None


def get_engine():
    global _engine
    if _engine is None:
        settings = get_settings()
        db_url = settings.normalized_database_url
        connect_args = {}
        engine_kwargs = {"pool_pre_ping": True}
        if db_url.startswith("sqlite"):
            connect_args = {"check_same_thread": False}
            engine_kwargs = {}
        _engine = create_engine(db_url, connect_args=connect_args, **engine_kwargs)
        if db_url.startswith("sqlite"):
            @event.listens_for(_engine, "connect")
            def _set_sqlite_pragma(dbapi_connection, _connection_record):
                cursor = dbapi_connection.cursor()
                cursor.execute("PRAGMA foreign_keys=ON")
                cursor.close()
    return _engine


def get_session_factory():
    global _SessionLocal
    if _SessionLocal is None:
        _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=get_engine())
    return _SessionLocal


def configure_database(db_url: str) -> None:
    """Reconfigure engine and session factory (used by tests)."""
    global _engine, _SessionLocal
    if _engine is not None:
        _engine.dispose()
    connect_args = {"check_same_thread": False} if db_url.startswith("sqlite") else {}
    kwargs = {} if db_url.startswith("sqlite") else {"pool_pre_ping": True}
    _engine = create_engine(db_url, connect_args=connect_args, **kwargs)
    if db_url.startswith("sqlite"):
        @event.listens_for(_engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_engine)


def get_db() -> Generator[Session, None, None]:
    session_factory = get_session_factory()
    db = session_factory()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    # Ensure models are imported before creating tables
    from backend.app import models  # noqa: F401
    engine = get_engine()
    Base.metadata.create_all(bind=engine)
    # create_all does not add columns to existing deployments; keep this small additive migration
    # safe for both the project's SQLite tests and PostgreSQL/Supabase.
    inspector = inspect(engine)
    if "user_preferences" in inspector.get_table_names():
        columns = {column["name"] for column in inspector.get_columns("user_preferences")}
        if "preferred_language" not in columns:
            with engine.begin() as connection:
                connection.execute(
                    text("ALTER TABLE user_preferences ADD COLUMN preferred_language VARCHAR(10) NOT NULL DEFAULT 'auto'")
                )
