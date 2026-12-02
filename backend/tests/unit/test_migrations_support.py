from tests.support.migrations import base_migration_url


def test_base_migration_url_prefers_migration_var(monkeypatch):
    monkeypatch.setenv("TEST_MIGRATION_DATABASE_URL", "postgresql+asyncpg://u:p@db:5432/mig")
    monkeypatch.setenv("TEST_DATABASE_URL", "postgresql+asyncpg://u:p@db:5432/test")
    assert base_migration_url() == "postgresql+asyncpg://u:p@db:5432/mig"


def test_base_migration_url_falls_back_to_test_database_url(monkeypatch):
    monkeypatch.delenv("TEST_MIGRATION_DATABASE_URL", raising=False)
    monkeypatch.setenv("TEST_DATABASE_URL", "postgresql+asyncpg://u:p@db:5432/test")
    assert base_migration_url() == "postgresql+asyncpg://u:p@db:5432/test"
