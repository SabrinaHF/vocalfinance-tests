from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models.financial_record import FinancialRecord
from app.repositories.financial_record_repository import FinancialRecordRepository
from tests.support.factories import create_record, create_user, record_kwargs, unique_tag


async def test_create_persists_record(db_session, user):
    kwargs = record_kwargs(user.id)
    record = FinancialRecord(**kwargs)
    db_session.add(record)
    await db_session.commit()
    await db_session.refresh(record)
    assert record.id is not None
    assert record.item == kwargs["item"]
    assert record.currency == "BRL"


async def test_list_orders_by_created_at_desc(db_session, user):
    tag = unique_tag()
    base = datetime.now(timezone.utc)
    first = await create_record(db_session, user, item=f"cafe-{tag}-a", transcript=f"t {tag} a", created_at=base - timedelta(seconds=30))
    second = await create_record(db_session, user, item=f"cafe-{tag}-b", transcript=f"t {tag} b", created_at=base - timedelta(seconds=10))
    third = await create_record(db_session, user, item=f"cafe-{tag}-c", transcript=f"t {tag} c", created_at=base)
    repository = FinancialRecordRepository(db_session)
    records = await repository.list_records(user_id=user.id, limit=10, offset=0, query=f"cafe-{tag}")
    assert [record.id for record in records] == [third.id, second.id, first.id]


async def test_search_filters_by_item(db_session, user):
    tag = unique_tag()
    wanted = await create_record(db_session, user, item=f"cafe-{tag}", transcript=f"t {tag}")
    other_user = await create_user(db_session)
    await create_record(db_session, other_user)
    repository = FinancialRecordRepository(db_session)
    records = await repository.list_records(user_id=user.id, limit=10, offset=0, query=f"cafe-{tag}")
    assert [record.id for record in records] == [wanted.id]


async def test_limit_and_offset_with_query(db_session, user):
    tag = unique_tag()
    created = []
    for index in range(5):
        created.append(await create_record(db_session, user, item=f"cafe-{tag}-{index}", transcript=f"t {tag} {index}"))
    repository = FinancialRecordRepository(db_session)
    first_page = await repository.list_records(user_id=user.id, limit=2, offset=0, query=f"cafe-{tag}")
    second_page = await repository.list_records(user_id=user.id, limit=2, offset=2, query=f"cafe-{tag}")
    assert len(first_page) == 2
    assert len(second_page) == 2
    assert {record.id for record in first_page}.isdisjoint({record.id for record in second_page})


async def test_quantity_check_rejects_zero(db_session, user):
    record = FinancialRecord(**record_kwargs(user.id, quantity=Decimal("0")))
    db_session.add(record)
    with pytest.raises(IntegrityError):
        await db_session.commit()
    await db_session.rollback()


async def test_list_filters_by_period_half_open(db_session, user):
    base = datetime(2026, 12, 1, 12, 0, 0, tzinfo=timezone.utc)
    start = datetime(2026, 12, 1, 0, 0, 0, tzinfo=timezone.utc)
    end = datetime(2026, 12, 2, 0, 0, 0, tzinfo=timezone.utc)
    inside_start = await create_record(db_session, user, item="borda-start", transcript="t", created_at=start)
    inside = await create_record(db_session, user, item="meio", transcript="t", created_at=base)
    await create_record(db_session, user, item="borda-end", transcript="t", created_at=end)
    repository = FinancialRecordRepository(db_session)
    records = await repository.list_records(user_id=user.id, limit=10, offset=0, start=start, end=end)
    ids = {record.id for record in records}
    assert inside_start.id in ids
    assert inside.id in ids
    assert len(records) == 2


async def test_summarize_groups_expenses_only_sorted(db_session, user):
    base = datetime(2026, 12, 1, 12, 0, 0, tzinfo=timezone.utc)
    start = datetime(2026, 12, 1, 0, 0, 0, tzinfo=timezone.utc)
    end = datetime(2026, 12, 2, 0, 0, 0, tzinfo=timezone.utc)
    await create_record(db_session, user, item="a", transcript="t", category="food", type="expense", quantity=Decimal("1"), unit_price=Decimal("120.00"), total=Decimal("120.00"), created_at=base)
    await create_record(db_session, user, item="b", transcript="t", category="transport", type="expense", quantity=Decimal("1"), unit_price=Decimal("80.00"), total=Decimal("80.00"), created_at=base)
    await create_record(db_session, user, item="c", transcript="t", category="salary", type="income", quantity=Decimal("1"), unit_price=Decimal("50.00"), total=Decimal("50.00"), created_at=base)
    repository = FinancialRecordRepository(db_session)
    expense_total, income_total, by_category = await repository.summarize(user.id, start, end)
    assert expense_total == Decimal("200.00")
    assert income_total == Decimal("50.00")
    assert by_category == [("food", Decimal("120.00")), ("transport", Decimal("80.00"))]


async def test_summarize_empty_period_zero_totals(db_session, user):
    start = datetime(2026, 12, 1, 0, 0, 0, tzinfo=timezone.utc)
    end = datetime(2026, 12, 2, 0, 0, 0, tzinfo=timezone.utc)
    repository = FinancialRecordRepository(db_session)
    expense_total, income_total, by_category = await repository.summarize(user.id, start, end)
    assert expense_total == Decimal("0")
    assert income_total == Decimal("0")
    assert by_category == []


async def test_get_for_user_other_user_returns_none(db_session, user):
    other_user = await create_user(db_session)
    record = await create_record(db_session, other_user)
    repository = FinancialRecordRepository(db_session)
    assert await repository.get_for_user(user.id, record.id) is None
    assert await repository.get_for_user(other_user.id, record.id) is not None


async def test_update_and_delete(db_session, user):
    record = await create_record(db_session, user, item="antigo")
    repository = FinancialRecordRepository(db_session)
    updated = await repository.update(record, {"item": "novo"})
    assert updated.item == "novo"
    await repository.delete(updated)
    assert await repository.get_for_user(user.id, record.id) is None
