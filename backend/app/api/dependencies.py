from app.core.permissions import Role
from app.database.connection import get_db
from app.identity.authorization import AuthenticatedPrincipal, get_current_principal
from app.identity.rbac import require_min_role

require_admin = require_min_role(Role.ADMIN)
require_super_admin = require_min_role(Role.SUPER_ADMIN)

__all__ = [
    "get_db",
    "AuthenticatedPrincipal",
    "get_current_principal",
    "require_admin",
    "require_super_admin",
]
