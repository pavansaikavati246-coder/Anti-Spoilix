# Anti-Spoilix — Versioned API Contracts (`/api/v1`)

## Conventions
- **Base Path:** `/api/v1`
- **Auth:** `Authorization: Bearer <JWT>`
- **Error Format:**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable description",
    "request_id": "req_01J..."
  }
}
```

## Endpoints

### Authentication & Identity
- `POST /api/v1/auth/register` — Register new user (`email`, `password`, `display_name`, `analytics_opt_in`) -> `201 AuthResponse`
- `POST /api/v1/auth/login` — Login (`email`, `password`) -> `200 AuthResponse`
- `POST /api/v1/auth/logout` — Revoke current session -> `204`

### Users & Privacy
- `GET /api/v1/users/me` — Fetch current user profile, preferences, and privacy consents
- `PUT /api/v1/users/me` — Update display name, preferences, or consent toggles
- `DELETE /api/v1/users/me/data` — Delete detection history and personal analytics data (privacy right-to-erasure)

### Catalog & Watchlist & Progress
- `GET /api/v1/catalog/search?q=<query>&media_type=<all|movie|tv>` — Search TMDB / cached local catalog
- `GET /api/v1/catalog/{content_id}` — Fetch content details, seasons, and episodes
- `GET /api/v1/watchlist` — List user's tracked titles with progress
- `POST /api/v1/watchlist` — Add title to watchlist (`content_id` or `tmdb_id` + `media_type`)
- `DELETE /api/v1/watchlist/{id}` — Remove title from watchlist
- `GET /api/v1/progress/{content_id}` — Get viewing/reading progress
- `PUT /api/v1/progress/{content_id}` — Update `current_season`, `current_episode`, `is_completed`, `status`

### Detection & Protection Rules
- `POST /api/v1/detection/analyze` — Single snippet analysis
- `POST /api/v1/detection/batch` — Batched extension snippet analysis (`BatchDetectionRequest` -> `BatchDetectionResponse`)
- `GET /api/v1/detection/history` — Paginated user detection history
- `GET /api/v1/protection/rules` — Fetch user protection rules, custom keywords, website rules
- `PUT /api/v1/protection/rules` — Replace/update protection rules, custom keywords, website rules

### Analytics & Feedback
- `GET /api/v1/analytics/overview` — Summary metrics for logged-in user
- `GET /api/v1/analytics/daily?days=14` — Daily detection/blocked time-series
- `GET /api/v1/analytics/websites` — Per-domain protection breakdown
- `POST /api/v1/feedback` — Submit false positive / false negative report

### Model & Admin (RBAC Protected)
- `GET /api/v1/model/status` — Active model version, inference service health, mode
- `GET /api/v1/model/metrics` — Latest validated offline evaluation metrics (`accuracy`, `precision`, `recall`, `f1`, `fpr`, `fnr`)
- `GET /api/v1/admin/overview` — Admin KPIs (`admin` / `super_admin`)
- `GET /api/v1/admin/users` — User management list (`admin` / `super_admin`)
- `PATCH /api/v1/admin/users/{user_id}/role` — Update role (`super_admin` only)
- `GET /api/v1/admin/feedback` — Feedback triage queue (`admin` / `super_admin`)
- `PATCH /api/v1/admin/feedback/{feedback_id}` — Resolve feedback (`admin` / `super_admin`)
- `GET /api/v1/admin/health` — Backend, PostgreSQL, Inference, Redis, TMDB health check
- `GET /api/v1/admin/audit-logs` — Audit trail (`super_admin` / `admin`)
