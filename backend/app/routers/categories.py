from fastapi import APIRouter

from app.schemas.category import CategoryList, CategoryOut
from app.services.categories import CATEGORIES

router = APIRouter(prefix="/api")


@router.get("/categories", response_model=CategoryList)
async def list_categories():
    return CategoryList(items=[CategoryOut(**entry) for entry in CATEGORIES])
