# Anti-Spoilix — Complete Architecture Design (Phase 02)

## 1. High-Level Architecture (5-Layer System)

This architecture directly implements the five-layer Anti-Spoilix reference diagram while keeping Extension, Web/Admin, FastAPI Backend, AI/NLP Engine, and PostgreSQL cleanly separated.

```mermaid
flowchart LR
    subgraph L1["Layer 1: Presentation & Extension"]
        WEB["Web App (React + TS)\nAccount, watchlist, settings, analytics"]
        ADM["Admin Interface\nRBAC, health and feedback"]
        EXT["Chromium Extension (MV3)\nPopup, options, service worker"]
        DOM["Site Adapters + DOM Observer\nExtract, deduplicate, protect, reveal"]
        DOM -->|selected text| EXT
    end

    subgraph L2["Layer 2: API Gateway & Backend (FastAPI)"]
        GW["API Gateway / Edge\nTLS, versioning, validation, rate limits"]
        ID["Identity + RBAC\nSessions / tokens"]
        PROF["Profile + Privacy\nConsent, deletion"]
        CAT["Catalog + Watchlist\nSeasons, progress"]
        DET["Detection Service\nBatch, cache, policy"]
        ANA["Analytics + Feedback\nAggregated events"]
        PROT["Protection Rules\nProgress + sensitivity"]

        GW --> ID
        GW --> PROF
        GW --> CAT
        GW --> DET
        GW --> ANA
        CAT -->|progress| PROT
        DET --> PROT
    end

    subgraph L3["Layer 3: AI / NLP Processing"]
        INF["Inference API (Python)\nPreprocess, context, classify"]
        TRN["Offline Training + Evaluation\nBaselines, transformer, calibration"]
        TRN -->|versioned model| INF
    end

    subgraph L4["Layer 4: Data & Integrations"]
        PG[("PostgreSQL\nAccounts, progress, history, audit")]
        CACHE[("Optional Short-Lived Cache\nDeduplication / batching")]
        TMDB["Metadata Provider (TMDB)\nServer-side credentials; fallback"]
    end

    subgraph L5["Layer 5: Operations, Security & Delivery"]
        SEC["Privacy + Security\nConsent, minimization, audit"]
        OBS["Observability\nMetrics, errors, alerts"]
        CICD["CI/CD + Deployment\nTests, migrations, model artifacts"]
    end

    WEB -->|HTTPS| GW
    ADM -->|HTTPS| GW
    EXT -->|batch| GW
    DET -->|inference| INF
    CAT -->|metadata| TMDB
    ID --> PG
    PROF --> PG
    CAT --> PG
    DET --> PG
    PROT --> PG
    ANA --> PG
    DET --> CACHE
```

---

## 2. Low-Level Component Architecture

### 2.1 Chrome Extension (`apps/extension`)
- **Content Layer (`content/` & `adapters/`):**
  - `adapter-registry.ts` resolves hostname/DOM heuristics to `youtube.adapter.ts`, `reddit.adapter.ts`, `social.adapter.ts`, `article.adapter.ts`, or `generic.adapter.ts`.
  - `dom-observer.ts` runs a debounced `MutationObserver` + `navigation-monitor.ts` (History API + URL polling fallback) to detect dynamically loaded posts/comments.
  - `text-extractor.ts` + `element-tracker.ts` normalize text, compute SHA-256/FNV fingerprints, and mark analyzed DOM nodes via `WeakSet` + data attributes.
  - `blur-manager.ts` + `spoiler-overlay.ts` wrap or overlay only the matched container inside an isolated Shadow DOM host so page CSS cannot break controls and untrusted text is rendered strictly via `textContent`.
- **Service Worker (`background/`):**
  - Stateless event-driven worker rehydrating configuration from `chrome.storage.local` / `chrome.storage.sync`.
  - `message-handler.ts` batches snippets (`MAX_BATCH_SIZE = 20`, `BATCH_WINDOW_MS = 120`) and calls FastAPI `/api/v1/detection/batch`.
  - On network/5xx/timeout failure, routes to `local-ml/fallback-detector.ts`, updates extension badge/status to `LOCAL_FALLBACK`, and schedules `chrome.alarms` retry for non-sensitive rule sync.

### 2.2 FastAPI Backend (`backend/app`)
- **Gateway & Middleware:** Request ID injection, structured JSON logging, CORS allowlist, sliding-window rate limiter, global exception mapping.
- **Domain Modules:**
  - `identity/`: Argon2/bcrypt password hashing, JWT access/refresh tokens, active session tracking, `require_roles(...)` RBAC dependency.
  - `profiles/`: Profile CRUD, privacy consent versioning, atomic data export/deletion.
  - `catalog/`: Server-side TMDB HTTP client (`httpx`) with circuit breaker and local PostgreSQL catalog cache (`content_catalog`, `seasons`, `episodes`).
  - `detection/`: Text normalization, fingerprint lookup in Redis (optional) or PostgreSQL TTL cache, batch proxy to `ai_engine`, invocation of `protection/policy_engine.py`.
  - `protection/`: Evaluates ML output (`is_spoiler`, `severity`, `category`, `entities`, `season_refs`, `episode_refs`) against user watchlist, progress, sensitivity (`low`, `medium`, `high`), custom keywords, and site rules.
  - `analytics/` & `feedback/`: Records non-PII detection aggregates and false-positive/false-negative reports.

### 2.3 AI / NLP Engine (`ai_engine`)
- Separate Python FastAPI microservice exposing `/health`, `/predict`, `/predict/batch`, and `/model/info`.
- **Pipeline Stages:**
  1. `preprocessing/`: Unicode normalization, URL/mention sanitization, sentence segmentation, lemmatization.
  2. `nlp/`: Entity recognition (`spaCy`/heuristic fallback), narrative cue extraction (death verbs, ending phrases, twist markers, season/episode regex + context parser), semantic similarity/context scoring.
  3. `features/`: TF-IDF n-gram vectorizer + engineered narrative/linguistic features.
  4. `classification/`: Primary calibrated ML classifier (`LogisticRegression` / `LinearSVC` / `MultinomialNB` selected by validation F1) + optional transformer semantic scorer + severity & category classifiers.

---

## 3. Data Flow Diagrams (DFD)

### 3.1 Real-Time Spoiler Detection Flow (Level 1 DFD)
```mermaid
sequenceDiagram
    autonumber
    participant Page as Supported Webpage DOM
    participant CS as Content Script + Adapter
    participant SW as Extension Service Worker
    participant API as FastAPI Backend (/api/v1/detection/batch)
    participant Cache as Redis / Dedup Cache
    participant AI as AI/NLP Inference API
    participant Pol as Protection Policy Engine
    participant DB as PostgreSQL

    Page->>CS: Initial load / MutationObserver DOM delta
    CS->>CS: Extract text, normalize, fingerprint, skip seen elements
    CS->>SW: Send batch of unseen element payloads
    SW->>API: POST /api/v1/detection/batch (JWT + domain + texts)
    API->>Cache: Check text fingerprint cache
    alt Cache Miss
        API->>AI: POST /predict/batch
        AI-->>API: Severity, category, entities, confidence
        API->>Cache: Store classification (TTL 300s)
    end
    API->>DB: Fetch user watchlist, progress, rules, keywords
    API->>Pol: Evaluate ML classification vs user progress & rules
    Pol-->>API: Action per item (blur | allow), reason, matched_title
    API->>DB: Log anonymized event & update daily stats (if consented)
    API-->>SW: Structured protection decisions
    SW-->>CS: Apply blur + Spoiler Warning Overlay on flagged elements
```

### 3.2 Offline / Backend Unavailable Flow
```mermaid
flowchart TD
    A["Content Script extracts snippet batch"] --> B["Service Worker calls Backend /detection/batch"]
    B -->|200 OK| C["Apply ML + Progress Policy decisions"]
    B -->|Network Error / Timeout / 5xx| D["Mark status = LOCAL_FALLBACK"]
    D --> E["Run local-ml/fallback-detector.ts using cached watchlist titles + custom keywords + local heuristic patterns"]
    E --> F["Blur matched elements with 'Local Fallback Mode' badge"]
    D --> G["Queue non-sensitive sync retry via chrome.alarms"]
```

---

## 4. API Communication Flow
- **Base Prefix:** `/api/v1`
- **Auth Header:** `Authorization: Bearer <access_token>`
- **Content-Type:** `application/json`
- **Envelope & Errors:** Consistent JSON error payloads (`{"error": {"code": "...", "message": "...", "request_id": "..."}}`) across all services.
- **Versioned Contracts:** Defined in [api-contracts.md](file:///d:/Minor%20Project/Anti-Spoilix%20AI/shared/contracts/api-contracts.md) and mirrored in `shared/types/` and `backend/app/schemas/`.

---

## 5. ML / NLP Pipeline Architecture

```mermaid
flowchart LR
    RAW["Raw Entertainment Text Dataset"] --> SPLIT["Stratified Train / Val / Test Split\n(Zero Leakage)"]
    SPLIT --> PREP["Text Preprocessing\nClean, Tokenize, Lemmatize"]
    PREP --> NLP["NLP Context & Entity Extraction\nNER, Narrative Cues, Season/Episode Refs"]
    NLP --> FEAT["Feature Engineering\nTF-IDF (1-2 grams) + Narrative Features"]
    FEAT --> TRAIN["Model Training & Tuning\nLogReg vs MultinomialNB vs LinearSVC + Transformer Eval"]
    TRAIN --> CAL["Probability Calibration & Thresholding"]
    CAL --> EVAL["Evaluation Suite\nAccuracy, P, R, F1, Confusion Matrix, FPR, FNR"]
    EVAL --> ART["Versioned Artifacts\nai_engine/artifacts/models + manifests"]
    ART --> SERVE["Inference API\n/predict & /predict/batch"]
```

---

## 6. Deployment Architecture

```mermaid
flowchart TB
    USER["User Browser\n(Chrome MV3 Extension + Web App + Admin App)"]
    VERCEL["Static Hosting (Vercel)\napps/web & apps/admin"]
    RENDER_API["Container / Web Service (Render)\nFastAPI Backend"]
    RENDER_AI["Container / Web Service (Render)\nAI/NLP Inference API"]
    SUPA[("Supabase PostgreSQL\nManaged DB + RLS")]
    REDIS[("Managed Redis (Optional)\nShort-lived Dedup Cache")]
    TMDB["TMDB REST API"]

    USER -->|HTTPS| VERCEL
    USER -->|HTTPS /api/v1| RENDER_API
    RENDER_API -->|Internal HTTPS| RENDER_AI
    RENDER_API -->|TLS Pool| SUPA
    RENDER_API -->|TLS| REDIS
    RENDER_API -->|HTTPS + API Key| TMDB
```
