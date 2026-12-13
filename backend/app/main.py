from contextlib import asynccontextmanager
import uuid

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.router import api_router
from app.catalog.metadata_service import ensure_seed_catalog
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.database.base import Base
from app.database.connection import AsyncSessionLocal, engine, get_db
from app.monitoring.health import check_system_health
from app.monitoring.metrics import metrics_store

settings = get_settings()
configure_logging(settings.LOG_LEVEL)


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        await ensure_seed_catalog(db)
    yield


app = FastAPI(
    title=f"{settings.APP_NAME} API",
    version="1.0.0",
    description="Context-Aware Spoiler Detection & Prevention Backend API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_context_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or f"req_{uuid.uuid4().hex[:12]}"
    request.state.request_id = request_id
    metrics_store.record_request()
    response = await call_next(request)
    if response.status_code >= 500:
        metrics_store.record_api_error()
    response.headers["X-Request-ID"] = request_id
    return response


register_exception_handlers(app)
app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/health", tags=["Health"])
async def public_health(db: AsyncSession = Depends(get_db)) -> dict:
    return await check_system_health(db)
