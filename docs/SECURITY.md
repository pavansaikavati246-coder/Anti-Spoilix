# Anti-Spoilix — Security & Privacy Architecture

- **Authentication & Passwords:** Bcrypt password hashing (`passlib`), signed HS256 JWT access tokens, hashed refresh sessions in `user_sessions`.
- **RBAC:** Server-side role enforcement (`user`, `admin`, `super_admin`) on every privileged FastAPI dependency (`require_admin`, `require_super_admin`).
- **Untrusted Webpage Input:** Extension overlays render inside isolated Shadow DOM roots using `textContent` (never `innerHTML`); backend validates all payloads via Pydantic v2.
- **Database Security:** Parameterized SQLAlchemy queries, PostgreSQL Row Level Security policies (`database/policies/rls.sql`), immutable `audit_logs`.
- **Privacy Minimization:** Stores SHA-256 text fingerprints instead of raw browsing history; supports explicit consent toggles and `DELETE /api/v1/users/me/data` right-to-erasure.
- **Rate Limiting & CSP:** Sliding-window rate limiter on auth/detection routes; strict Manifest V3 `script-src 'self'; object-src 'self';`.
