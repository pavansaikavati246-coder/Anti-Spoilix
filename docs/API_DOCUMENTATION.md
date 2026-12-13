# Anti-Spoilix — API Documentation

Base URL (Local): `http://localhost:8000/api/v1`  
Interactive OpenAPI / Swagger UI: `http://localhost:8000/docs`

See canonical contracts in [api-contracts.md](../../shared/contracts/api-contracts.md).

## Authentication Header
```
Authorization: Bearer <access_token>
```

## Key Flows
1. **Register / Login:** `POST /api/v1/auth/register`, `POST /api/v1/auth/login`
2. **Catalog & Watchlist:** `GET /api/v1/catalog/search`, `POST /api/v1/watchlist`, `PUT /api/v1/progress/{content_id}`
3. **Real-Time Spoiler Detection:** `POST /api/v1/detection/batch` (returns ML classification + user progress protection policy decision per element)
4. **Rules & Feedback:** `GET/PUT /api/v1/protection/rules`, `POST /api/v1/feedback`
5. **Analytics & Privacy:** `GET /api/v1/analytics/overview`, `GET /api/v1/analytics/daily`, `DELETE /api/v1/users/me/data`
6. **Admin & RBAC:** `GET /api/v1/admin/overview`, `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/{id}/role` (`super_admin`), `GET /api/v1/admin/audit-logs`
