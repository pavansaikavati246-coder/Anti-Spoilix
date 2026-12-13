# Anti-Spoilix — Database Design Specification

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ user_roles : has
    users ||--o{ user_sessions : owns
    users ||--|| user_profiles : has
    users ||--|| user_preferences : configures
    users ||--o{ privacy_consents : records
    users ||--o{ user_watchlists : tracks
    users ||--o{ user_content_progress : records
    users ||--o{ detection_history : logs
    users ||--o{ detection_feedback : submits
    users ||--|| protection_rules : defines
    users ||--o{ custom_keywords : configures
    users ||--o{ protected_websites : configures
    users ||--o{ analytics_events : emits
    users ||--o{ audit_logs : triggers

    content_catalog ||--o{ seasons : contains
    seasons ||--o{ episodes : contains
    content_catalog ||--o{ user_watchlists : referenced_by
    content_catalog ||--o{ user_content_progress : tracked_in

    detection_history ||--o{ detection_events : contains
    detection_history ||--o{ detection_feedback : receives

    model_versions ||--o{ model_evaluations : evaluated_by
```

## 2. Core Domains & Tables
1. **Identity (`identity.sql`):** `users`, `user_roles` (`user`, `admin`, `super_admin`), `user_sessions` (hashed refresh/session tokens, revocation, expiry).
2. **Profiles & Privacy (`profiles.sql`):** `user_profiles`, `user_preferences`, `privacy_consents` (versioned consent state, telemetry opt-in, deletion requests).
3. **Catalog & Watchlist (`catalog.sql`, `watchlist.sql`):** `content_catalog` (TMDB ID, media type, title, overview, release date), `seasons`, `episodes`, `user_watchlists`, `user_content_progress` (`current_season`, `current_episode`, `reading_chapter`, `is_completed`).
4. **Detection & Feedback (`detection.sql`):** `detection_history` (request summary, domain, mode, latency — stores fingerprint hash, never unnecessary full page text), `detection_events` (severity, category, confidence, action taken, matched content ID), `detection_feedback` (`false_positive`, `false_negative`, `wrong_title`, review status).
5. **Protection (`protection.sql`):** `protection_rules` (sensitivity, auto_blur, protect_untracked, fallback_enabled), `custom_keywords`, `protected_websites` (`allow` / `block` / `strict`).
6. **Analytics & Model Governance (`analytics.sql`):** `analytics_events`, `aggregated_statistics`, `model_versions`, `model_evaluations`.
7. **Audit (`audit.sql`):** `audit_logs` (actor ID, action, target resource, metadata JSONB, IP hash, timestamp).

## 3. Security & Privacy Controls
- UUID primary keys across user-facing tables to prevent ID enumeration.
- Foreign key `ON DELETE CASCADE` on user-owned tables to support clean GDPR-style data deletion.
- Composite indexes on `(user_id, created_at)`, `(text_fingerprint, model_version)`, and `(user_id, content_id)`.
- Row Level Security (RLS) policies in `database/policies/rls.sql` restricting user rows to `current_setting('app.current_user_id', true)` when RLS session context is active.
