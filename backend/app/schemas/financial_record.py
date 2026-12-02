from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_serializer, model_validator

from app.services.categories import category_label


def format_quantity(value: Decimal) -> str:
    return str(value.normalize())


def format_money(value: Decimal) -> str:
    return f"{value:.2f}"


class FinancialRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    type: str
    category: str
    category_label: str = ""
    item: str
    quantity: Decimal
    unit_price: Decimal
    total: Decimal
    currency: str
    transcript: str
    normalized_text: str | None = None
    created_at: datetime

    @field_serializer("quantity")
    def serialize_quantity(self, value: Decimal) -> str:
        return format_quantity(value)

    @field_serializer("unit_price", "total")
    def serialize_money(self, value: Decimal) -> str:
        return format_money(value)

    @classmethod
    def from_orm_with_label(cls, record) -> "FinancialRecordOut":
        payload = {
            "id": record.id,
            "type": record.type,
            "category": record.category,
            "category_label": category_label(record.category),
            "item": record.item,
            "quantity": record.quantity,
            "unit_price": record.unit_price,
            "total": record.total,
            "currency": record.currency,
            "transcript": record.transcript,
            "normalized_text": record.normalized_text,
            "created_at": record.created_at,
        }
        return cls(**payload)


class FinancialRecordList(BaseModel):
    items: list[FinancialRecordOut]
    limit: int
    offset: int


class FinancialRecordUpdate(BaseModel):
    item: str | None = None
    type: Literal["income", "expense"] | None = None
    category: str | None = None
    quantity: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)
    unit_price: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    created_at: AwareDatetime | None = None

    @model_validator(mode="before")
    @classmethod
    def reject_explicit_null(cls, data):
        if isinstance(data, dict):
            for value in data.values():
                if value is None:
                    raise ValueError("explicit null not allowed")
        return data


class CategoryTotal(BaseModel):
    category: str
    category_label: str = ""
    total: Decimal

    @field_serializer("total")
    def serialize_money(self, value: Decimal) -> str:
        return format_money(value)


class FinancialSummary(BaseModel):
    start: datetime
    end: datetime
    expense_total: Decimal
    income_total: Decimal
    balance: Decimal
    expense_by_category: list[CategoryTotal]

    @field_serializer("expense_total", "income_total", "balance")
    def serialize_money(self, value: Decimal) -> str:
        return format_money(value)
