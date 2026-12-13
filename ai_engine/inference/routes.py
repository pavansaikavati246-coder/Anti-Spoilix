from fastapi import APIRouter, HTTPException

from ai_engine.inference.model_loader import load_active_model
from ai_engine.inference.predictor import SpoilerPredictor
from ai_engine.inference.response_builder import (
    InferenceBatchRequest,
    InferenceBatchResponse,
    InferenceItemRequest,
    InferenceItemResponse,
)

router = APIRouter()
predictor = SpoilerPredictor()


@router.get("/health")
def inference_health() -> dict:
    bundle = load_active_model()
    return {
        "status": "healthy" if bundle is not None else "degraded_no_model",
        "model_loaded": bundle is not None,
        "model_version": bundle.version if bundle else None,
        "algorithm": bundle.algorithm if bundle else None,
    }


@router.get("/model/info")
def model_info() -> dict:
    bundle = load_active_model()
    if bundle is None:
        raise HTTPException(status_code=503, detail="Model artifact not loaded")
    return bundle.manifest


@router.post("/predict", response_model=InferenceItemResponse)
def predict_single(item: InferenceItemRequest) -> InferenceItemResponse:
    try:
        _, _, preds = predictor.predict_batch([item])
        return preds[0]
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/predict/batch", response_model=InferenceBatchResponse)
def predict_batch(payload: InferenceBatchRequest) -> InferenceBatchResponse:
    try:
        version, algo, preds = predictor.predict_batch(payload.items)
        return InferenceBatchResponse(
            model_version=version,
            algorithm=algo,
            predictions=preds,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
