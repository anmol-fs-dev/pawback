from fastapi import APIRouter

from app.api.v1 import (
    activation,
    admin,
    auth,
    dashboard,
    health,
    health_records,
    medical,
    payments,
    pet_identity,
    pets,
    products,
    public,
    qr,
    recovery,
    studio,
    users,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(dashboard.router)
# Mount pet_identity before pets so /pets/shared-with-me is not shadowed by /pets/{pet_id}.
api_router.include_router(pet_identity.router)
api_router.include_router(pets.router)
api_router.include_router(health_records.router)
api_router.include_router(medical.router)
api_router.include_router(qr.router)
api_router.include_router(activation.router)
api_router.include_router(recovery.router)
api_router.include_router(public.router)
api_router.include_router(products.router)
api_router.include_router(studio.router)
api_router.include_router(payments.router)
api_router.include_router(admin.router)
