# Anti-Spoilix — Testing & Quality Assurance

## Test Suites
1. **AI / NLP Engine (`ai_engine/tests/test_ai_engine.py`):** Normalization, context extraction, dataset integrity, leak-free training & evaluation, inference `/health` & `/predict/batch`.
2. **Backend Unit, API & Security (`backend/tests/`):**
   - `unit/test_policy_engine.py`: Season/episode progress evaluation, completed-series handling, custom keywords, site allowlists.
   - `api/test_api_flows.py`: Registration, catalog search, watchlist, progress updates, live ML batch detection, analytics, feedback, privacy erasure.
   - `security/test_rbac_security.py`: 401 unauthenticated, 403 cross-role blocks, Super Admin role promotion + audit logging.
3. **Chrome Extension (`apps/extension/tests/extension.test.ts`):** Site adapter resolution, deduplicated DOM extraction, local fallback detection, blur overlay injection.
4. **Web & Admin Apps (`apps/web/tests/`, `apps/admin/tests/`):** Component & routing rendering verification.
