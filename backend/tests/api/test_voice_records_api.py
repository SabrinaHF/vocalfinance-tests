import uuid

import pytest

from app.core.errors import AppError
from app.main import app
from app.models.financial_record import FinancialRecord
from app.routers.voice_records import get_voice_record_service
from tests.support.factories import create_record, record_kwargs
from tests.support.fakes import FakeVoiceRecordService


def build_record(user_id, **overrides):
    data = record_kwargs(user_id, **overrides)
    data["id"] = uuid.uuid4()
    return FinancialRecord(**data)


async def test_post_without_file_returns_400(auth_client):
    response = await auth_client.post("/api/voice-records")
    assert response.status_code == 400
    assert response.json() == {"error": {"code": "AUDIO_MISSING", "message": "Nenhum áudio recebido."}}


async def test_voice_requires_auth_401_without_debug(client):
    response = await client.post("/api/voice-records")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"
    assert "debug" not in response.json()


async def test_voice_requires_auth_401_with_file(client, user):
    fake = FakeVoiceRecordService(record=build_record(user.id))
    app.dependency_overrides[get_voice_record_service] = lambda: fake
    try:
        response = await client.post(
            "/api/voice-records",
            files={"file": ("audio.m4a", b"fake-audio", "audio/m4a")},
        )
    finally:
        app.dependency_overrides.pop(get_voice_record_service, None)
    assert response.status_code == 401
    assert fake.calls == 0


async def test_post_unsupported_mime_returns_415(auth_client, user):
    fake = FakeVoiceRecordService(record=build_record(user.id))
    app.dependency_overrides[get_voice_record_service] = lambda: fake
    try:
        response = await auth_client.post(
            "/api/voice-records",
            files={"file": ("notes.txt", b"hello", "text/plain")},
        )
    finally:
        app.dependency_overrides.pop(get_voice_record_service, None)
    assert response.status_code == 415
    assert response.json()["error"]["code"] == "AUDIO_UNSUPPORTED"
    assert fake.calls == 0


async def test_post_too_large_returns_413(auth_client, user):
    fake = FakeVoiceRecordService(record=build_record(user.id))
    app.dependency_overrides[get_voice_record_service] = lambda: fake
    try:
        response = await auth_client.post(
            "/api/voice-records",
            files={"file": ("audio.mp3", b"x" * (11 * 1024 * 1024), "audio/mpeg")},
        )
    finally:
        app.dependency_overrides.pop(get_voice_record_service, None)
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "AUDIO_TOO_LARGE"
    assert fake.calls == 0


async def test_post_maps_service_error_to_status_and_format(auth_client):
    fake = FakeVoiceRecordService(error=AppError("NOT_FINANCIAL", "Isso não parece um gasto ou ganho. Tente de novo.", 422))
    app.dependency_overrides[get_voice_record_service] = lambda: fake
    try:
        response = await auth_client.post(
            "/api/voice-records",
            files={"file": ("audio.m4a", b"fake-audio", "audio/m4a")},
        )
    finally:
        app.dependency_overrides.pop(get_voice_record_service, None)
    assert response.status_code == 422
    assert response.json() == {"error": {"code": "NOT_FINANCIAL", "message": "Isso não parece um gasto ou ganho. Tente de novo."}}


async def test_post_returns_201_with_record(auth_client, user):
    record = build_record(user.id, item="cafe-teste")
    fake = FakeVoiceRecordService(record=record)
    app.dependency_overrides[get_voice_record_service] = lambda: fake
    try:
        response = await auth_client.post(
            "/api/voice-records",
            files={"file": ("audio.m4a", b"fake-audio", "audio/m4a")},
        )
    finally:
        app.dependency_overrides.pop(get_voice_record_service, None)
    assert response.status_code == 201
    payload = response.json()
    assert payload["item"] == "cafe-teste"
    assert payload["quantity"] == "3"
    assert payload["unit_price"] == "5.00"
    assert payload["total"] == "15.00"
    assert payload["category_label"] == "Alimentação"


async def test_voice_record_saved_with_user_id(auth_client, db_session, user):
    from app.repositories.financial_record_repository import FinancialRecordRepository
    from app.services.voice_record_service import VoiceRecordService
    from tests.support.fakes import FakeDecision, FakeExtraction, FakeRewrite, FakeTranscription, good_decision, good_extraction

    service = VoiceRecordService(
        transcription=FakeTranscription("comprei cafe"),
        decision=FakeDecision([good_decision()]),
        extraction=FakeExtraction([good_extraction()]),
        rewrite=FakeRewrite("x"),
        threshold=0.6,
    )
    record = await service.register(b"audio", "audio.m4a", "audio/m4a", db_session, user.id)
    assert record.user_id == user.id
    repository = FinancialRecordRepository(db_session)
    owned = await repository.list_records(user_id=user.id, limit=10, offset=0)
    assert {r.id for r in owned} == {record.id}


@pytest.mark.parametrize(
    "mime",
    [
        "audio/3gpp",
        "video/3gpp",
        "audio/3gpp2",
        "video/3gpp2",
        "audio/3gp",
        "video/3gp",
        "audio/amr",
    ],
)
async def test_post_android_low_quality_mimes_are_accepted(auth_client, user, mime):
    fake = FakeVoiceRecordService(record=build_record(user.id))
    app.dependency_overrides[get_voice_record_service] = lambda: fake
    try:
        response = await auth_client.post(
            "/api/voice-records",
            files={"file": ("audio.3gp", b"fake-audio", mime)},
        )
    finally:
        app.dependency_overrides.pop(get_voice_record_service, None)
    assert response.status_code == 201
    assert fake.calls == 1


async def test_post_without_origin_reaches_handler(auth_client, user):
    fake = FakeVoiceRecordService(record=build_record(user.id))
    app.dependency_overrides[get_voice_record_service] = lambda: fake
    try:
        response = await auth_client.post(
            "/api/voice-records",
            files={"file": ("audio.m4a", b"fake-audio", "audio/m4a; codecs=mp4a.40.2")},
            headers={},
        )
    finally:
        app.dependency_overrides.pop(get_voice_record_service, None)
    assert "origin" not in {key.lower() for key in response.request.headers}
    assert response.status_code == 201
    assert fake.calls == 1
