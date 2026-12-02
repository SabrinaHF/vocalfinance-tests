import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from app.models.financial_record import FinancialRecord
from app.models.user import User
from app.models.user_session import UserSession
from app.services.auth_rules import hash_token
from app.services.password_hasher import hash_password


def unique_tag() -> str:
    return uuid.uuid4().hex[:8]


async def create_user(session, username=None, password="senha-teste-123"):
    tag = unique_tag()
    name = username if username is not None else f"user_{tag}"
    user = User(username=name, password_hash=hash_password(password))
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


def record_kwargs(user_id, **overrides):
    tag = unique_tag()
    data = {
        "user_id": user_id,
        "type": "expense",
        "category": "food",
        "item": f"cafe-{tag}",
        "quantity": Decimal("3"),
        "unit_price": Decimal("5.00"),
        "total": Decimal("15.00"),
        "currency": "BRL",
        "transcript": f"comprei cafe {tag}",
        "normalized_text": None,
        "created_at": datetime.now(timezone.utc),
    }
    data.update(overrides)
    return data


async def create_record(session, user, **overrides):
    kwargs = record_kwargs(user.id, **overrides)
    record = FinancialRecord(**kwargs)
    session.add(record)
    await session.commit()
    await session.refresh(record)
    return record


async def create_session(session, user, expires_at=None) -> str:
    import secrets

    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    record = UserSession(
        user_id=user.id,
        token_hash=hash_token(token),
        expires_at=expires_at if expires_at is not None else now + timedelta(days=30),
    )
    session.add(record)
    await session.commit()
    return token
