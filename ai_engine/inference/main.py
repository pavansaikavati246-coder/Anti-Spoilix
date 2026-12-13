from contextlib import asynccontextmanager
from fastapi import FastAPI

from ai_engine.inference.model_loader import load_active_model
from ai_engine.inference.routes import router as inference_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    load_active_model()
    yield


app = FastAPI(
    title="Anti-Spoilix AI / NLP Inference API",
    version="1.0.0",
    description="Context-aware spoiler detection and narrative classification service.",
    lifespan=lifespan,
)

app.include_router(inference_router)
