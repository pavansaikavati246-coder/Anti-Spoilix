from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedPrincipal, get_current_principal, get_db
from app.feedback.feedback_service import submit_feedback
from app.schemas.feedback import FeedbackCreateRequest, FeedbackResponseSchema

router = APIRouter(prefix="/feedback", tags=["Feedback"])


@router.post("", response_model=FeedbackResponseSchema, status_code=status.HTTP_201_CREATED)
async def post_feedback(
    payload: FeedbackCreateRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: AsyncSession = Depends(get_db),
) -> FeedbackResponseSchema:
    return await submit_feedback(db, principal.user_id, payload)
