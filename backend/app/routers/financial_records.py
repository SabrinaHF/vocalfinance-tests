from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import AwareDatetime
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user
from app.core.errors import AppError
from app.db.session import get_session
from app.models.user import User
from app.repositories.financial_record_repository import FinancialRecordRepository
from app.schemas.financial_record import (
    CategoryTotal,
    FinancialRecordList,
    FinancialRecordOut,
    FinancialRecordUpdate,
    FinancialSummary,
)
from app.services.categories import category_label
from app.services.record_rules import CATEGORY_TYPES, compute_edited_total

router = APIRouter(prefix="/api")


def get_period(
    start: AwareDatetime | None = Query(default=None),
    end: AwareDatetime | None = Query(default=None),
) -> tuple:
    if (start is None) != (end is None):
        raise AppError("VALIDATION_ERROR", "Dados inválidos.", 422)
    if start is not None and end is not None and end <= start:
        raise AppError("VALIDATION_ERROR", "Dados inválidos.", 422)
    return start, end


def get_required_period(
    start: AwareDatetime | None = Query(default=None),
    end: AwareDatetime | None = Query(default=None),
) -> tuple:
    if start is None or end is None:
        raise AppError("VALIDATION_ERROR", "Dados inválidos.", 422)
    if end <= start:
        raise AppError("VALIDATION_ERROR", "Dados inválidos.", 422)
    return start, end


@router.get("/financial-records", response_model=FinancialRecordList)
async def list_financial_records(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    q: str | None = Query(default=None),
    period: tuple = Depends(get_period),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
):
    start, end = period
    repository = FinancialRecordRepository(session)
    records = await repository.list_records(user_id=user.id, limit=limit, offset=offset, query=q, start=start, end=end)
    items = [FinancialRecordOut.from_orm_with_label(record) for record in records]
    return FinancialRecordList(items=items, limit=limit, offset=offset)


@router.get("/financial-records/summary", response_model=FinancialSummary)
async def get_financial_summary(
    period: tuple = Depends(get_required_period),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
):
    start, end = period
    repository = FinancialRecordRepository(session)
    expense_total, income_total, by_category = await repository.summarize(user.id, start, end)
    balance = Decimal(income_total) - Decimal(expense_total)
    items = [
        CategoryTotal(category=code, category_label=category_label(code), total=total) for code, total in by_category
    ]
    return FinancialSummary(
        start=start,
        end=end,
        expense_total=expense_total,
        income_total=income_total,
        balance=balance,
        expense_by_category=items,
    )


@router.patch("/financial-records/{record_id}", response_model=FinancialRecordOut)
async def patch_financial_record(
    record_id: UUID,
    body: FinancialRecordUpdate,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
):
    repository = FinancialRecordRepository(session)
    record = await repository.get_for_user(user.id, record_id)
    if record is None:
        raise AppError("RECORD_NOT_FOUND", "Registro não encontrado.", 404)
    data = body.model_dump(exclude_unset=True)
    item_result = record.item
    if "item" in data:
        stripped = data["item"].strip() if isinstance(data["item"], str) else ""
        if not 1 <= len(stripped) <= 120:
            raise AppError("VALIDATION_ERROR", "Dados inválidos.", 422)
        item_result = stripped
    type_result = data.get("type", record.type)
    category_result = data.get("category", record.category)
    if "category" in data or "type" in data:
        if CATEGORY_TYPES.get(category_result) != type_result:
            raise AppError("CATEGORY_TYPE_MISMATCH", "Categoria não combina com o tipo.", 422)
    quantity_result = Decimal(str(data.get("quantity", record.quantity)))
    unit_price_result = Decimal(str(data.get("unit_price", record.unit_price)))
    created_result = data.get("created_at", record.created_at)
    try:
        total_result = compute_edited_total(quantity_result, unit_price_result)
    except ValueError:
        raise AppError("VALIDATION_ERROR", "Dados inválidos.", 422) from None
    changes = {
        "item": item_result,
        "type": type_result,
        "category": category_result,
        "quantity": quantity_result,
        "unit_price": unit_price_result,
        "total": total_result,
        "created_at": created_result,
    }
    updated = await repository.update(record, changes)
    return FinancialRecordOut.from_orm_with_label(updated)


@router.delete("/financial-records/{record_id}", status_code=204)
async def delete_financial_record(
    record_id: UUID,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
):
    repository = FinancialRecordRepository(session)
    record = await repository.get_for_user(user.id, record_id)
    if record is None:
        raise AppError("RECORD_NOT_FOUND", "Registro não encontrado.", 404)
    await repository.delete(record)
    return None
