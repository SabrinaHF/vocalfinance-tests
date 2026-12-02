from datetime import datetime, timedelta, timezone

from app.repositories.session_repository import SessionRepository
from app.services.auth_rules import hash_token
from tests.support.factories import unique_tag


async def test_find_valid_user_returns_user(db_session, user):
    repository = SessionRepository(db_session)
    token_hash = hash_token(f"token-{unique_tag()}")
    await repository.create(user.id, token_hash, datetime.now(timezone.utc) + timedelta(days=30))
    found = await repository.find_valid_user(token_hash)
    assert found is not None
    assert found.id == user.id


async def test_expired_session_returns_none(db_session, user):
    repository = SessionRepository(db_session)
    token_hash = hash_token(f"token-{unique_tag()}")
    await repository.create(user.id, token_hash, datetime.now(timezone.utc) - timedelta(seconds=1))
    assert await repository.find_valid_user(token_hash) is None


async def test_delete_by_token_hash_removes_session(db_session, user):
    repository = SessionRepository(db_session)
    token_hash = hash_token(f"token-{unique_tag()}")
    await repository.create(user.id, token_hash, datetime.now(timezone.utc) + timedelta(days=30))
    await repository.delete_by_token_hash(token_hash)
    assert await repository.find_valid_user(token_hash) is None
