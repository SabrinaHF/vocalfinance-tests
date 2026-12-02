import os
import uuid

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text


def alembic_config(database_url: str) -> Config:
    config = Config("alembic.ini")
    config.set_main_option("sqlalchemy.url", database_url)
    return config


def split_target(base_async_url: str, db_name: str) -> tuple[str, str]:
    prefix = base_async_url.rsplit("/", 1)[0]
    async_url = f"{prefix}/{db_name}"
    sync_url = async_url.replace("postgresql+asyncpg://", "postgresql://")
    return async_url, sync_url


def admin_sync_url(base_async_url: str) -> str:
    return base_async_url.replace("postgresql+asyncpg://", "postgresql://").rsplit("/", 1)[0] + "/postgres"


def base_migration_url() -> str:
    base_async_url = os.getenv("TEST_MIGRATION_DATABASE_URL", "") or os.getenv("TEST_DATABASE_URL", "")
    if not base_async_url:
        from app.core.config import settings

        base_async_url = settings.test_database_url
    if not base_async_url:
        raise RuntimeError("TEST_MIGRATION_DATABASE_URL is not configured")
    return base_async_url


def create_disposable_db(base_async_url: str) -> tuple[str, str, str]:
    suffix = uuid.uuid4().hex[:8]
    db_name = f"vocal_mig_{suffix}"
    admin_url = admin_sync_url(base_async_url)
    target_async_url, target_sync_url = split_target(base_async_url, db_name)
    admin_engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    with admin_engine.connect() as connection:
        connection.execute(text(f'CREATE DATABASE "{db_name}"'))
    admin_engine.dispose()
    return db_name, target_async_url, target_sync_url


def drop_disposable_db(base_async_url: str, db_name: str) -> None:
    admin_url = admin_sync_url(base_async_url)
    cleanup_engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    with cleanup_engine.connect() as connection:
        connection.execute(
            text(
                "SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
                f"WHERE datname = '{db_name}' AND pid <> pg_backend_pid()"
            )
        )
        connection.execute(text(f'DROP DATABASE IF EXISTS "{db_name}"'))
    cleanup_engine.dispose()


def upgrade_to(config: Config, revision: str) -> None:
    command.upgrade(config, revision)


def table_names(sync_url: str) -> list[str]:
    engine = create_engine(sync_url)
    try:
        return inspect(engine).get_table_names()
    finally:
        engine.dispose()
