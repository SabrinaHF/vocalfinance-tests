from app.services.categories import CATEGORIES


async def test_categories_public_lists_all_24(client):
    response = await client.get("/api/categories")
    assert response.status_code == 200
    payload = response.json()
    assert len(payload["items"]) == 24
    assert payload["items"] == CATEGORIES
