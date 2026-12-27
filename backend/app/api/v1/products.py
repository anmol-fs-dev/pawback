from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.admin import ProductRead
from app.services.admin_service import ProductService

router = APIRouter(prefix="/products", tags=["Products"])


@router.get("", response_model=list[ProductRead], summary="List active QR tag products")
def list_public_products(db: Session = Depends(get_db)) -> list[ProductRead]:
    products = ProductService(db).list_products(include_inactive=False)
    return [ProductRead.model_validate(p) for p in products]


@router.get("/{product_id}", response_model=ProductRead, summary="Get a single product detail")
def get_public_product(product_id: UUID, db: Session = Depends(get_db)) -> ProductRead:
    product = ProductService(db).get_product(product_id, allow_inactive=False)
    return ProductRead.model_validate(product)
