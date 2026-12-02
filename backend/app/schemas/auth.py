from uuid import UUID

from pydantic import BaseModel


class AuthRequest(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    id: UUID
    username: str


class AuthResponse(BaseModel):
    token: str
    user: UserOut
