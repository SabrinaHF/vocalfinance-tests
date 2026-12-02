from fastapi import Depends, Header

from app.core.errors import AppError
from app.db.session import get_session
from app.models.user import User
from app.repositories.session_repository import SessionRepository
from app.services.auth_rules import hash_token


async def get_current_user(
    authorization: str | None = Header(default=None), session=Depends(get_session)
) -> User:
    if not authorization:
        raise AppError("UNAUTHORIZED", "Sessão expirada. Entre novamente.", 401)
    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise AppError("UNAUTHORIZED", "Sessão expirada. Entre novamente.", 401)
    repository = SessionRepository(session)
    user = await repository.find_valid_user(hash_token(parts[1].strip()))
    if user is None:
        raise AppError("UNAUTHORIZED", "Sessão expirada. Entre novamente.", 401)
    return user
