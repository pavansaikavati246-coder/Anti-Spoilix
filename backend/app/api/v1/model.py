from fastapi import APIRouter, Depends

from app.api.dependencies import AuthenticatedPrincipal, get_current_principal
from app.integrations.inference_client import InferenceClient

router = APIRouter(prefix="/model", tags=["Model"])


@router.get("/status")
async def model_status(
    _: AuthenticatedPrincipal = Depends(get_current_principal),
) -> dict:
    return await InferenceClient().health()


@router.get("/metrics")
async def model_metrics(
    _: AuthenticatedPrincipal = Depends(get_current_principal),
) -> dict:
    return await InferenceClient().model_info()
