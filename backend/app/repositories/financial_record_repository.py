from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.financial_record import FinancialRecord


class FinancialRecordRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(
        self,
        record_type: str,
        category: str,
        item: str,
        quantity,
        unit_price,
        total,
        transcript: str,
        normalized_text: str | None,
        user_id,
    ) -> FinancialRecord:
        record = FinancialRecord(
            user_id=user_id,
            type=record_type,
            category=category,
            item=item,
            quantity=quantity,
            unit_price=unit_price,
            total=total,
            currency="BRL",
            transcript=transcript,
            normalized_text=normalized_text,
        )
        self.session.add(record)
        await self.session.commit()
        await self.session.refresh(record)
        return record

    async def list_records(
        self,
        user_id,
        limit: int,
        offset: int,
        query: str | None = None,
        start: datetime | None = None,
        end: datetime | None = None,
    ) -> list[FinancialRecord]:
        statement = (
            select(FinancialRecord)
            .where(FinancialRecord.user_id == user_id)
            .order_by(FinancialRecord.created_at.desc(), FinancialRecord.id.desc())
        )
        if query:
            statement = statement.where(FinancialRecord.item.ilike(f"%{query}%"))
        if start is not None:
            statement = statement.where(FinancialRecord.created_at >= start)
        if end is not None:
            statement = statement.where(FinancialRecord.created_at < end)
        statement = statement.limit(limit).offset(offset)
        result = await self.session.execute(statement)
        return list(result.scalars().all())

    async def count_records(self, user_id, query: str | None = None) -> int:
        statement = select(func.count()).select_from(FinancialRecord).where(FinancialRecord.user_id == user_id)
        if query:
            statement = statement.where(FinancialRecord.item.ilike(f"%{query}%"))
        result = await self.session.execute(statement)
        return int(result.scalar_one())

    async def get_for_user(self, user_id, record_id) -> FinancialRecord | None:
        try:
            identifier = UUID(str(record_id)) if not isinstance(record_id, UUID) else record_id
        except ValueError:
            return None
        statement = (
            select(FinancialRecord).where(FinancialRecord.id == identifier, FinancialRecord.user_id == user_id)
        )
        result = await self.session.execute(statement)
        return result.scalars().first()

    async def update(self, record: FinancialRecord, changes: dict) -> FinancialRecord:
        for key, value in changes.items():
            setattr(record, key, value)
        await self.session.commit()
        await self.session.refresh(record)
        return record

    async def delete(self, record: FinancialRecord) -> None:
        await self.session.delete(record)
        await self.session.commit()

    async def summarize(self, user_id, start: datetime, end: datetime) -> tuple[Decimal, Decimal, list[tuple[str, Decimal]]]:
        expense_statement = select(func.coalesce(func.sum(FinancialRecord.total), 0)).where(
            FinancialRecord.user_id == user_id,
            FinancialRecord.type == "expense",
            FinancialRecord.created_at >= start,
            FinancialRecord.created_at < end,
        )
        income_statement = select(func.coalesce(func.sum(FinancialRecord.total), 0)).where(
            FinancialRecord.user_id == user_id,
            FinancialRecord.type == "income",
            FinancialRecord.created_at >= start,
            FinancialRecord.created_at < end,
        )
        expense_total = Decimal(str((await self.session.execute(expense_statement)).scalar_one()))
        income_total = Decimal(str((await self.session.execute(income_statement)).scalar_one()))
        grouped = (
            select(FinancialRecord.category, func.sum(FinancialRecord.total).label("total"))
            .where(
                FinancialRecord.user_id == user_id,
                FinancialRecord.type == "expense",
                FinancialRecord.created_at >= start,
                FinancialRecord.created_at < end,
            )
            .group_by(FinancialRecord.category)
            .order_by(func.sum(FinancialRecord.total).desc(), FinancialRecord.category.asc())
        )
        rows = (await self.session.execute(grouped)).all()
        by_category = [(row[0], Decimal(str(row[1]))) for row in rows]
        return expense_total, income_total, by_category
