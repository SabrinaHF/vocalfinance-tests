import pytest
from sqlalchemy.exc import IntegrityError

from app.repositories.user_repository import UserRepository
from app.services.password_hasher import hash_password
from tests.support.factories import unique_tag


async def test_create_and_get_by_username(db_session):
    repository = UserRepository(db_session)
    username = f"user_{unique_tag()}".lower()
    user = await repository.create(username, hash_password("segredo123"))
    assert user.id is not None
    found = await repository.get_by_username(username)
    assert found is not None
    assert found.id == user.id


async def test_duplicate_username_raises_integrity_error(db_session):
    repository = UserRepository(db_session)
    username = f"user_{unique_tag()}".lower()
    await repository.create(username, hash_password("segredo123"))
    with pytest.raises(IntegrityError):
        await repository.create(username, hash_password("outra-senha"))
    await db_session.rollback()
