from fastapi import APIRouter, Depends, Header
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user
from app.db.session import get_session
from app.models.user import User
from app.schemas.auth import AuthRequest, AuthResponse, UserOut
from app.services.auth_rules import hash_token
from app.services.auth_service import AuthService

router = APIRouter(prefix="/api/auth")


def auth_response(user: User, token: str) -> AuthResponse:
    return AuthResponse(token=token, user=UserOut(id=user.id, username=user.username))


@router.post("/register", response_model=AuthResponse, status_code=201)
async def register(body: AuthRequest, session: AsyncSession = Depends(get_session)):
    service = AuthService(session)
    user, token = await service.register(body.username, body.password)
    return auth_response(user, token)


@router.post("/login", response_model=AuthResponse)
async def login(body: AuthRequest, session: AsyncSession = Depends(get_session)):
    service = AuthService(session)
    user, token = await service.login(body.username, body.password)
    return auth_response(user, token)


@router.post("/logout", status_code=204)
async def logout(
    user: User = Depends(get_current_user),
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
):
    token = authorization.split()[1].strip() if authorization else ""
    service = AuthService(session)
    await service.logout(token)
    return None


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)):
    return UserOut(id=user.id, username=user.username)
