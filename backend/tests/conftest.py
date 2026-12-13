from pathlib import Path
import sys

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

# Ensure monorepo root & backend root are importable
MONOREPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = MONOREPO_ROOT / "backend"
if str(MONOREPO_ROOT) not in sys.path:
    sys.path.insert(0, str(MONOREPO_ROOT))
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.rate_limiter import rate_limiter
from app.database.base import Base
from app.database.connection import get_db
from app.integrations.gemini_client import GeminiClient
from app.integrations.inference_client import InferenceClient
from app.main import app
from ai_engine.inference.predictor import SpoilerPredictor
from ai_engine.inference.response_builder import InferenceItemRequest


@pytest_asyncio.fixture()
async def test_session_factory(tmp_path: Path):
    db_file = tmp_path / "test_anti_spoilix.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_file}", future=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    yield factory
    await engine.dispose()


@pytest_asyncio.fixture()
async def client(test_session_factory, monkeypatch):
    rate_limiter.reset()

    async def override_get_db():
        async with test_session_factory() as session:
            yield session

    # Wire real trained SpoilerPredictor into InferenceClient during backend tests
    predictor = SpoilerPredictor()

    async def real_inprocess_predict(self, items):
        reqs = [InferenceItemRequest(**item) for item in items]
        version, algo, preds = predictor.predict_batch(reqs)
        return {
            "model_version": version,
            "algorithm": algo,
            "predictions": [p.model_dump() for p in preds],
        }

    async def real_inprocess_health(self):
        return {"status": "healthy", "model_loaded": True, "model_version": "1.0.0"}

    async def no_network_gemini_classify(self, text, context_title=None):
        return None

    monkeypatch.setattr(InferenceClient, "predict_batch", real_inprocess_predict)
    monkeypatch.setattr(InferenceClient, "health", real_inprocess_health)
    monkeypatch.setattr(GeminiClient, "classify_spoiler", no_network_gemini_classify)
    app.dependency_overrides[get_db] = override_get_db

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac

    app.dependency_overrides.clear()
