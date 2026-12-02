from datetime import datetime, timezone
from decimal import Decimal

from app.core.errors import AppError
from app.db.session import get_session
from app.main import app
from tests.support.factories import create_record, create_user, unique_tag


async def test_health_returns_ok(client):
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


async def test_list_returns_items_with_strings(auth_client, db_session, user):
    tag = unique_tag()
    first = await create_record(db_session, user, item=f"cafe-{tag}-1", transcript=f"t {tag} 1")
    second = await create_record(db_session, user, item=f"cafe-{tag}-2", transcript=f"t {tag} 2")
    response = await auth_client.get("/api/financial-records", params={"q": f"cafe-{tag}", "limit": 50, "offset": 0})
    assert response.status_code == 200
    payload = response.json()
    assert payload["limit"] == 50
    assert payload["offset"] == 0
    ids = {item["id"] for item in payload["items"]}
    assert {str(first.id), str(second.id)} == ids
    sample = payload["items"][0]
    assert sample["quantity"] == "3"
    assert sample["unit_price"] == "5.00"
    assert sample["total"] == "15.00"
    assert sample["category_label"] == "Alimentação"


async def test_list_search_filters_by_q(auth_client, db_session, user):
    tag = unique_tag()
    wanted = await create_record(db_session, user, item=f"cafe-{tag}", transcript=f"t {tag}")
    other_user = await create_user(db_session)
    await create_record(db_session, other_user)
    response = await auth_client.get("/api/financial-records", params={"q": f"cafe-{tag}"})
    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == [str(wanted.id)]


async def test_list_requires_auth_401(client):
    response = await client.get("/api/financial-records")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"


async def test_list_only_own_records(auth_client, db_session, user):
    tag = unique_tag()
    await create_record(db_session, user, item=f"mine-{tag}", transcript=f"t {tag}")
    other_user = await create_user(db_session)
    await create_record(db_session, other_user, item=f"other-{tag}", transcript=f"t {tag} other")
    response = await auth_client.get("/api/financial-records", params={"q": tag})
    assert response.status_code == 200
    items = response.json()["items"]
    assert len(items) == 1
    assert items[0]["item"] == f"mine-{tag}"


async def test_list_limit_out_of_range_returns_422(auth_client):
    assert (await auth_client.get("/api/financial-records", params={"limit": 0})).status_code == 422
    assert (await auth_client.get("/api/financial-records", params={"limit": 101})).status_code == 422
    assert (await auth_client.get("/api/financial-records", params={"offset": -1})).status_code == 422


async def test_app_error_format(client):
    async def failing_session():
        raise AppError("DB_UNAVAILABLE", "Banco de dados indisponível.", 503)
        yield None

    app.dependency_overrides[get_session] = failing_session
    try:
        response = await client.get("/health")
    finally:
        app.dependency_overrides.pop(get_session, None)
    assert response.status_code == 503
    assert response.json() == {"error": {"code": "DB_UNAVAILABLE", "message": "Banco de dados indisponível."}}


async def test_list_with_period(auth_client, db_session, user):
    start = datetime(2026, 12, 1, 0, 0, 0, tzinfo=timezone.utc)
    end = datetime(2026, 12, 2, 0, 0, 0, tzinfo=timezone.utc)
    inside = await create_record(db_session, user, created_at=datetime(2026, 12, 1, 12, 0, 0, tzinfo=timezone.utc))
    await create_record(db_session, user, created_at=datetime(2026, 12, 3, 12, 0, 0, tzinfo=timezone.utc))
    response = await auth_client.get(
        "/api/financial-records", params={"start": start.isoformat(), "end": end.isoformat()}
    )
    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == [str(inside.id)]


async def test_period_naive_datetime_422(auth_client):
    response = await auth_client.get(
        "/api/financial-records", params={"start": "2026-12-01T00:00:00", "end": "2026-12-02T00:00:00"}
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_list_period_requires_both_422(auth_client):
    response = await auth_client.get(
        "/api/financial-records", params={"start": "2026-12-01T00:00:00+00:00"}
    )
    assert response.status_code == 422
    response = await auth_client.get(
        "/api/financial-records",
        params={"start": "2026-12-02T00:00:00+00:00", "end": "2026-12-01T00:00:00+00:00"},
    )
    assert response.status_code == 422


async def test_summary_requires_auth_401(client):
    response = await client.get(
        "/api/financial-records/summary",
        params={"start": "2026-12-01T00:00:00+00:00", "end": "2026-12-02T00:00:00+00:00"},
    )
    assert response.status_code == 401


async def test_summary_shape_and_values(auth_client, db_session, user):
    start = datetime(2026, 12, 1, 0, 0, 0, tzinfo=timezone.utc)
    end = datetime(2026, 12, 2, 0, 0, 0, tzinfo=timezone.utc)
    base = datetime(2026, 12, 1, 12, 0, 0, tzinfo=timezone.utc)
    await create_record(db_session, user, category="food", type="expense", quantity=Decimal("1"), unit_price=Decimal("120.00"), total=Decimal("120.00"), created_at=base)
    await create_record(db_session, user, category="transport", type="expense", quantity=Decimal("1"), unit_price=Decimal("80.00"), total=Decimal("80.00"), created_at=base)
    await create_record(db_session, user, category="salary", type="income", quantity=Decimal("1"), unit_price=Decimal("50.00"), total=Decimal("50.00"), created_at=base)
    response = await auth_client.get(
        "/api/financial-records/summary", params={"start": start.isoformat(), "end": end.isoformat()}
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["expense_total"] == "200.00"
    assert payload["income_total"] == "50.00"
    assert payload["balance"] == "-150.00"
    assert payload["expense_by_category"] == [
        {"category": "food", "category_label": "Alimentação", "total": "120.00"},
        {"category": "transport", "category_label": "Transporte", "total": "80.00"},
    ]


async def test_summary_missing_end_422(auth_client):
    response = await auth_client.get(
        "/api/financial-records/summary", params={"start": "2026-12-01T00:00:00+00:00"}
    )
    assert response.status_code == 422


async def test_patch_recomputes_total(auth_client, db_session, user):
    record = await create_record(db_session, user, item="cafe", quantity=Decimal("3"), unit_price=Decimal("5.00"), total=Decimal("15.00"))
    response = await auth_client.patch(
        f"/api/financial-records/{record.id}",
        json={"item": "Café expresso", "quantity": "3", "unit_price": "6.00"},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["item"] == "Café expresso"
    assert payload["total"] == "18.00"


async def test_patch_explicit_null_422(auth_client, db_session, user):
    record = await create_record(db_session, user)
    response = await auth_client.patch(f"/api/financial-records/{record.id}", json={"item": None})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_patch_invalid_type_422(auth_client, db_session, user):
    record = await create_record(db_session, user)
    response = await auth_client.patch(f"/api/financial-records/{record.id}", json={"type": "foo"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_patch_category_type_mismatch_422(auth_client, db_session, user):
    record = await create_record(db_session, user, type="expense", category="food")
    response = await auth_client.patch(f"/api/financial-records/{record.id}", json={"type": "income"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "CATEGORY_TYPE_MISMATCH"


async def test_patch_empty_item_422(auth_client, db_session, user):
    record = await create_record(db_session, user)
    response = await auth_client.patch(f"/api/financial-records/{record.id}", json={"item": "  "})
    assert response.status_code == 422


async def test_patch_zero_quantity_422(auth_client, db_session, user):
    record = await create_record(db_session, user)
    response = await auth_client.patch(f"/api/financial-records/{record.id}", json={"quantity": "0"})
    assert response.status_code == 422


async def test_patch_naive_created_at_422(auth_client, db_session, user):
    record = await create_record(db_session, user)
    response = await auth_client.patch(f"/api/financial-records/{record.id}", json={"created_at": "2026-12-01T12:00:00"})
    assert response.status_code == 422


async def test_patch_other_user_404(auth_client, db_session, user):
    other_user = await create_user(db_session)
    record = await create_record(db_session, other_user)
    response = await auth_client.patch(f"/api/financial-records/{record.id}", json={"item": "novo"})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "RECORD_NOT_FOUND"


async def test_patch_invalid_uuid_422(auth_client):
    response = await auth_client.patch("/api/financial-records/not-a-uuid", json={"item": "x"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_delete_204_then_404(auth_client, db_session, user):
    record = await create_record(db_session, user)
    response = await auth_client.delete(f"/api/financial-records/{record.id}")
    assert response.status_code == 204
    assert (await auth_client.delete(f"/api/financial-records/{record.id}")).status_code == 404


async def test_delete_other_user_404(auth_client, db_session):
    other_user = await create_user(db_session)
    record = await create_record(db_session, other_user)
    response = await auth_client.delete(f"/api/financial-records/{record.id}")
    assert response.status_code == 404
