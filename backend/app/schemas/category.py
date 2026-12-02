from pydantic import BaseModel


class CategoryOut(BaseModel):
    code: str
    label: str
    type: str


class CategoryList(BaseModel):
    items: list[CategoryOut]
