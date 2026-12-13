# Anti-Spoilix — System Design Specification

## 1. Module Responsibilities & Boundaries
| Package | Language / Runtime | Owns | Must Never Contain |
| :--- | :--- | :--- | :--- |
| `apps/extension` | TS / React / MV3 | DOM extraction, adapters, overlays, popup, options, local fallback | Database credentials, TMDB keys, backend business secrets |
| `apps/web` | TS / React / Vite | User dashboard, watchlist, progress, analytics, settings, privacy | Admin-only privileged controls without backend RBAC |
| `apps/admin` | TS / React / Vite | RBAC admin console, feedback moderation, model/API health | Direct SQL access |
| `backend` | Python / FastAPI | Auth, RBAC, catalog, watchlist, protection policy, orchestration | ML training scripts or raw DOM parsing |
| `ai_engine` | Python / FastAPI + Sklearn/NLP | Preprocessing, NLP features, training, evaluation, inference API | User session logic or personal watchlist state |
| `database` | PostgreSQL SQL | Canonical schema, RLS policies, seeds | Application code |
| `shared` | TS / Markdown | Cross-client DTOs, constants, API contracts | Runtime secrets |

## 2. Protection Policy Decision Matrix (ML + User Progress)
The ML engine outputs:
- `label`: `non_spoiler` | `potential_spoiler` | `major_spoiler`
- `category`: `none` | `plot_twist` | `character_death` | `ending_revelation` | `identity_revelation` | `episode_revelation`
- `confidence`: float `[0.0, 1.0]`
- `detected_entities`: string[]
- `season_ref`: int | null
- `episode_ref`: int | null

The **Protection Policy Engine** (`backend/app/protection/policy_engine.py`) evaluates:
1. **Site Rule Check:** Is the domain disabled/allowlisted by the user? If disabled, return `allow`.
2. **Custom Keyword Check:** Does text match user-configured protected keywords? If yes, escalate to `blur` (`reason = custom_keyword`).
3. **Sensitivity Threshold:**
   - `low`: Blur only `major_spoiler` with confidence `>= 0.78`.
   - `medium`: Blur `major_spoiler` (`>= 0.60`) and `potential_spoiler` (`>= 0.72`).
   - `high`: Blur `major_spoiler` (`>= 0.45`) and `potential_spoiler` (`>= 0.55`).
4. **User Progress Evaluation (`progress_evaluator.py`):**
   - Match `detected_entities` / text against titles in the user's `user_watchlists`.
   - If the user marked the title **completed** (`status == 'completed'`), downgrade/allow unless `strict_rewatch_mode` is enabled.
   - If the user is on `(current_season, current_episode)`:
     - If `season_ref` / `episode_ref` is `<= user_progress`, return `allow` (user already watched it!).
     - If `season_ref` / `episode_ref` is `> user_progress` OR unknown narrative revelation for an active unwatched title, apply `blur` (`reason = unfinished_progress`).
   - If the user is NOT tracking the referenced title and `protect_untracked_spoilers` is enabled, apply standard sensitivity threshold for `major_spoiler`.

## 3. Caching & Deduplication Strategy
- **Extension In-Memory (`WeakSet<HTMLElement>` + `Map<fingerprint, Decision>`):** Prevents re-scanning unchanged DOM nodes on scroll.
- **Optional Redis Cache (`ai:clf:{sha256(normalized_text)}:{model_version}`):** Caches **model classification only** (never user-specific policy decisions!) for 300 seconds so multiple users seeing the same viral post reuse ML inference safely while keeping personal progress evaluation 100% isolated per user.
