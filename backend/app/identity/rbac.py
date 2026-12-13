from fastapi import Depends, HTTPException, status

from app.core.permissions import ROLE_HIERARCHY, Role
from app.identity.authorization import AuthenticatedPrincipal, get_current_principal


def require_min_role(min_role: Role):
    async def _guard(
        principal: AuthenticatedPrincipal = Depends(get_current_principal),
    ) -> AuthenticatedPrincipal:
        if ROLE_HIERARCHY[principal.role] < ROLE_HIERARCHY[min_role]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Requires {min_role.value} privileges or higher.",
            )
        return principal

    return _guard
