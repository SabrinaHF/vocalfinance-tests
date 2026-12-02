from datetime import datetime, timezone

from sqlalchemy import select

from app.models.user import User
from app.models.user_session import UserSession


class SessionRepository:
    def __init__(self, session):
        self.session = session

    async def create(self, user_id, token_hash: str, expires_at) -> UserSession:
        record = UserSession(user_id=user_id, token_hash=token_hash, expires_at=expires_at)
        self.session.add(record)
        await self.session.commit()
        await self.session.refresh(record)
        return record

    async def find_valid_user(self, token_hash: str) -> User | None:
        now = datetime.now(timezone.utc)
        statement = (
            select(User)
            .join(UserSession, UserSession.user_id == User.id)
            .where(UserSession.token_hash == token_hash, UserSession.expires_at > now)
        )
        result = await self.session.execute(statement)
        return result.scalars().first()

    async def delete_by_token_hash(self, token_hash: str) -> None:
        statement = select(UserSession).where(UserSession.token_hash == token_hash)
        result = await self.session.execute(statement)
        record = result.scalars().first()
        if record is not None:
            await self.session.delete(record)
            await self.session.commit()
