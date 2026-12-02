from datetime import datetime, timedelta, timezone

from tests.support.factories import create_session, create_user, unique_tag


async def test_register_returns_201_with_token_and_lowercase_username(client, db_session):
    tag = unique_tag()
    response = await client.post("/api/auth/register", json={"username": f"  User_{tag}  ", "password": "segredo123"})
    assert response.status_code == 201
    payload = response.json()
    assert payload["user"]["username"] == f"user_{tag}".lower()
    assert "token" in payload
    assert payload["user"]["id"]


async def test_register_duplicate_409(client, db_session, user):
    response = await client.post("/api/auth/register", json={"username": user.username, "password": "segredo123"})
    assert response.status_code == 409
    assert response.json() == {"error": {"code": "USERNAME_TAKEN", "message": "Esse nome de usuário já existe."}}


async def test_register_invalid_username_422(client):
    response = await client.post("/api/auth/register", json={"username": "ab", "password": "segredo123"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID_USERNAME"


async def test_register_invalid_password_422(client):
    response = await client.post("/api/auth/register", json={"username": f"user_{unique_tag()}", "password": "12345"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID_PASSWORD"


async def test_register_malformed_body_422_error_shape(client):
    response = await client.post("/api/auth/register", json={"username": "so-username"})
    assert response.status_code == 422
    assert response.json() == {"error": {"code": "VALIDATION_ERROR", "message": "Dados inválidos."}}


async def test_login_ok(client, db_session):
    user = await create_user(db_session, password="segredo123")
    response = await client.post("/api/auth/login", json={"username": user.username, "password": "segredo123"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["user"]["username"] == user.username
    assert "token" in payload


async def test_login_wrong_password_401(client, db_session):
    user = await create_user(db_session, password="segredo123")
    response = await client.post("/api/auth/login", json={"username": user.username, "password": "errada123"})
    assert response.status_code == 401
    assert response.json() == {"error": {"code": "INVALID_CREDENTIALS", "message": "Usuário ou senha incorretos."}}


async def test_login_unknown_user_401(client):
    response = await client.post("/api/auth/login", json={"username": f"nope_{unique_tag()}", "password": "segredo123"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"


async def test_me_requires_auth_401(client):
    response = await client.get("/api/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"


async def test_me_ok(auth_client, user):
    response = await auth_client.get("/api/auth/me")
    assert response.status_code == 200
    assert response.json() == {"id": str(user.id), "username": user.username}


async def test_logout_invalidates_token(auth_client):
    response = await auth_client.post("/api/auth/logout")
    assert response.status_code == 204
    assert (await auth_client.get("/api/auth/me")).status_code == 401


async def test_expired_session_401(client, db_session, user):
    token = await create_session(db_session, user, expires_at=datetime.now(timezone.utc) - timedelta(seconds=1))
    client.headers["Authorization"] = f"Bearer {token}"
    response = await client.get("/api/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"


async def test_malformed_authorization_header_401(client, user):
    client.headers["Authorization"] = "Token abc"
    assert (await client.get("/api/auth/me")).status_code == 401
    client.headers["Authorization"] = "Bearer "
    assert (await client.get("/api/auth/me")).status_code == 401
