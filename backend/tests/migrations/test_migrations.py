import pytest
from sqlalchemy import create_engine, inspect, text

from tests.support.migrations import (
    alembic_config,
    base_migration_url,
    create_disposable_db,
    drop_disposable_db,
)

pytestmark = pytest.mark.migrations


def run_upgrade(target_async_url, revision):
    import os

    os.environ["DATABASE_URL"] = target_async_url
    command_upgrade(alembic_config(target_async_url), revision)


def command_upgrade(config, revision):
    from alembic import command

    command.upgrade(config, revision)


def command_downgrade(config, revision):
    from alembic import command

    command.downgrade(config, revision)


def test_upgrade_clean_and_reapply(monkeypatch):
    base_async_url = base_migration_url()
    db_name, target_async_url, target_sync_url = create_disposable_db(base_async_url)
    try:
        monkeypatch.setenv("DATABASE_URL", target_async_url)
        command_upgrade(alembic_config(target_async_url), "head")
        engine = create_engine(target_sync_url)
        try:
            inspector = inspect(engine)
            assert "financial_records" in inspector.get_table_names()
            indexes = {index["name"] for index in inspector.get_indexes("financial_records")}
            assert "ix_financial_records_created_at" in indexes
        finally:
            engine.dispose()
        command_upgrade(alembic_config(target_async_url), "head")
        command_downgrade(alembic_config(target_async_url), "-1")
        engine = create_engine(target_sync_url)
        try:
            inspector = inspect(engine)
            names = inspector.get_table_names()
            assert "financial_records" in names
            assert "users" not in names
        finally:
            engine.dispose()
        command_upgrade(alembic_config(target_async_url), "head")
        command_downgrade(alembic_config(target_async_url), "base")
        engine = create_engine(target_sync_url)
        try:
            assert "financial_records" not in inspect(engine).get_table_names()
        finally:
            engine.dispose()
        command_upgrade(alembic_config(target_async_url), "head")
    finally:
        drop_disposable_db(base_async_url, db_name)


def test_upgrade_clean_creates_users_and_ownership(monkeypatch):
    base_async_url = base_migration_url()
    db_name, target_async_url, target_sync_url = create_disposable_db(base_async_url)
    try:
        monkeypatch.setenv("DATABASE_URL", target_async_url)
        command_upgrade(alembic_config(target_async_url), "head")
        engine = create_engine(target_sync_url)
        try:
            inspector = inspect(engine)
            names = inspector.get_table_names()
            assert "users" in names
            assert "user_sessions" in names
            columns = {col["name"]: col for col in inspector.get_columns("financial_records")}
            assert "user_id" in columns
            assert columns["user_id"]["nullable"] is False
            fks = {fk["name"] for fk in inspector.get_foreign_keys("financial_records")}
            assert "fk_financial_records_user_id" in fks
            indexes = {index["name"] for index in inspector.get_indexes("financial_records")}
            assert "ix_financial_records_user_id_created_at" in indexes
        finally:
            engine.dispose()
        command_upgrade(alembic_config(target_async_url), "head")
        engine = create_engine(target_sync_url)
        try:
            inspector = inspect(engine)
            assert "users" in inspector.get_table_names()
        finally:
            engine.dispose()
    finally:
        drop_disposable_db(base_async_url, db_name)


def test_upgrade_from_0001_deletes_orphan_records(monkeypatch):
    base_async_url = base_migration_url()
    db_name, target_async_url, target_sync_url = create_disposable_db(base_async_url)
    try:
        monkeypatch.setenv("DATABASE_URL", target_async_url)
        command_upgrade(alembic_config(target_async_url), "0001")
        engine = create_engine(target_sync_url)
        try:
            with engine.begin() as connection:
                for index in range(2):
                    connection.execute(
                        text(
                            "INSERT INTO financial_records (type, category, item, quantity, unit_price, total, transcript) "
                            f"VALUES ('expense', 'food', 'cafe-{index}', 1, 5.00, 5.00, 't-{index}')"
                        )
                    )
                count = connection.execute(text("SELECT count(*) FROM financial_records")).scalar_one()
                assert count == 2
        finally:
            engine.dispose()
        command_upgrade(alembic_config(target_async_url), "head")
        engine = create_engine(target_sync_url)
        try:
            with engine.begin() as connection:
                count = connection.execute(text("SELECT count(*) FROM financial_records")).scalar_one()
                assert count == 0
            columns = {col["name"]: col for col in inspect(engine).get_columns("financial_records")}
            assert columns["user_id"]["nullable"] is False
        finally:
            engine.dispose()
    finally:
        drop_disposable_db(base_async_url, db_name)


def test_downgrade_then_upgrade(monkeypatch):
    base_async_url = base_migration_url()
    db_name, target_async_url, target_sync_url = create_disposable_db(base_async_url)
    try:
        monkeypatch.setenv("DATABASE_URL", target_async_url)
        command_upgrade(alembic_config(target_async_url), "head")
        command_downgrade(alembic_config(target_async_url), "-1")
        engine = create_engine(target_sync_url)
        try:
            inspector = inspect(engine)
            assert "financial_records" in inspector.get_table_names()
            assert "users" not in inspector.get_table_names()
            assert "user_sessions" not in inspector.get_table_names()
            columns = {col["name"] for col in inspector.get_columns("financial_records")}
            assert "user_id" not in columns
        finally:
            engine.dispose()
        command_upgrade(alembic_config(target_async_url), "head")
        engine = create_engine(target_sync_url)
        try:
            inspector = inspect(engine)
            assert "users" in inspector.get_table_names()
            columns = {col["name"]: col for col in inspector.get_columns("financial_records")}
            assert columns["user_id"]["nullable"] is False
        finally:
            engine.dispose()
    finally:
        drop_disposable_db(base_async_url, db_name)


def test_upgrade_with_existing_nullable_user_id_column(monkeypatch):
    base_async_url = base_migration_url()
    db_name, target_async_url, target_sync_url = create_disposable_db(base_async_url)
    try:
        monkeypatch.setenv("DATABASE_URL", target_async_url)
        command_upgrade(alembic_config(target_async_url), "0001")
        engine = create_engine(target_sync_url)
        try:
            with engine.begin() as connection:
                connection.execute(text("ALTER TABLE financial_records ADD COLUMN user_id UUID"))
        finally:
            engine.dispose()
        command_upgrade(alembic_config(target_async_url), "head")
        engine = create_engine(target_sync_url)
        try:
            columns = {col["name"]: col for col in inspect(engine).get_columns("financial_records")}
            assert columns["user_id"]["nullable"] is False
        finally:
            engine.dispose()
    finally:
        drop_disposable_db(base_async_url, db_name)
