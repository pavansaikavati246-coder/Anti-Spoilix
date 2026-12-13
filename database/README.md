# Anti-Spoilix Database Layer

PostgreSQL canonical schema, Row Level Security (RLS) policies, seed data, and migration references.

## Schema Modules (`schema/`)
1. `identity.sql` — Users, roles, sessions
2. `profiles.sql` — Profiles, preferences, privacy consents
3. `catalog.sql` — Media catalog, seasons, episodes
4. `watchlist.sql` — User watchlists and season/episode progress
5. `detection.sql` — Fingerprinted detection history, events, feedback
6. `protection.sql` — Protection rules, custom keywords, protected websites
7. `analytics.sql` — Analytics events, aggregated stats, model versions, evaluations
8. `audit.sql` — Immutable audit trail
