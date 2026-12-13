from fastapi import APIRouter

from app.api.v1 import (
    admin,
    analytics,
    auth,
    catalog,
    dataset,
    detection,
    feedback,
    model,
    progress,
    protection,
    public,
    users,
    watchlist,
)

api_router = APIRouter()
api_router.include_router(public.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(catalog.router)
api_router.include_router(watchlist.router)
api_router.include_router(progress.router)
api_router.include_router(detection.router)
api_router.include_router(dataset.router)
api_router.include_router(protection.router)
api_router.include_router(analytics.router)
api_router.include_router(feedback.router)
api_router.include_router(model.router)
api_router.include_router(admin.router)
