import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy.exc import IntegrityError

from app.core.errors import AppError
from app.repositories.session_repository import SessionRepository
from app.repositories.user_repository import UserRepository
from app.services.auth_rules import hash_token, is_valid_password, is_valid_username, normalize_username
from app.services.password_hasher import hash_password, verify_password

_DUMMY_HASH = hash_password("dummy-password-for-timing-equalization")


class AuthService:
    def __init__(self, session):
        self.session = session
        self.users = UserRepository(session)
        self.sessions = SessionRepository(session)

    async def register(self, username: str, password: str) -> tuple:
        normalized = normalize_username(username)
        if not is_valid_username(normalized):
            raise AppError("INVALID_USERNAME", "Use de 3 a 30 letras minúsculas, números, _ ou .", 422)
        if not is_valid_password(password):
            raise AppError("INVALID_PASSWORD", "A senha precisa ter de 6 a 128 caracteres.", 422)
        try:
            user = await self.users.create(normalized, hash_password(password))
        except IntegrityError:
            await self.session.rollback()
            raise AppError("USERNAME_TAKEN", "Esse nome de usuário já existe.", 409) from None
        token = secrets.token_urlsafe(32)
        now = datetime.now(timezone.utc)
        await self.sessions.create(user.id, hash_token(token), now + timedelta(days=30))
        return user, token

    async def login(self, username: str, password: str) -> tuple:
        normalized = normalize_username(username)
        user = await self.users.get_by_username(normalized)
        if user is None:
            verify_password(password, _DUMMY_HASH)
            raise AppError("INVALID_CREDENTIALS", "Usuário ou senha incorretos.", 401)
        if not verify_password(password, user.password_hash):
            raise AppError("INVALID_CREDENTIALS", "Usuário ou senha incorretos.", 401)
        token = secrets.token_urlsafe(32)
        now = datetime.now(timezone.utc)
        await self.sessions.create(user.id, hash_token(token), now + timedelta(days=30))
        return user, token

    async def logout(self, token: str) -> None:
        await self.sessions.delete_by_token_hash(hash_token(token))
