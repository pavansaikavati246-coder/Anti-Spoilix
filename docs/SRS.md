# Anti-Spoilix — Software Requirements Specification (SRS)

**Tagline:** *"Browse. Watch. Read. Stay Spoiler-Free."*

## 1. Purpose & Vision
Anti-Spoilix is a context-aware, AI/NLP-powered Chromium Manifest V3 extension paired with a companion React web application, an RBAC-protected Admin interface, a Python FastAPI backend, a dedicated ML/NLP inference engine, and a PostgreSQL database. Unlike naive keyword blockers, Anti-Spoilix distinguishes general media discussions from actual narrative revelations and evaluates each detection against the user's personal viewing/reading progress.

## 2. System Scope (5-Layer Architecture)
1. **Presentation & Extension (`apps/extension`, `apps/web`, `apps/admin`):** MV3 extension with site adapters and `MutationObserver`, non-destructive spoiler blurring/reveal overlays, compact popup/options, companion React web app, and Admin console.
2. **API Gateway & Backend (`backend`):** FastAPI service managing TLS/versioning/rate limits, Identity + RBAC, Profile + Privacy, Catalog + Watchlist, Detection orchestration, Protection Rules, and Analytics + Feedback.
3. **AI / NLP Processing (`ai_engine`):** Text preprocessing, NER/linguistic/contextual analysis, classical ML + transformer classification, offline training/calibration, and versioned model serving.
4. **Data & Integrations (`database`, external providers):** PostgreSQL (accounts, progress, history, audit, RLS), optional short-lived Redis cache (deduplication/batching), and server-side TMDB metadata integration with fallback.
5. **Operations, Security & Delivery (`infrastructure`, `.github`, `docs`):** Privacy minimization, observability (metrics/errors/alerts), automated CI/CD, database migrations, and deployment automation.

## 3. User Roles
- **Unauthenticated / Offline Extension User:** Local fallback protection, clearly labeled local mode, local settings persistence.
- **User (`user`):** Full watchlist, season/episode progress, sensitivity/keyword/website rules, detection history, analytics, privacy consent, and data deletion.
- **Admin (`admin`):** User statistics, detection activity, feedback moderation, model performance monitoring, API/DB health.
- **Super Admin (`super_admin`):** Full Admin permissions plus role management, user administration, system settings, and audit log oversight.

## 4. Functional Requirements Summary
- **FR-01:** Modular site adapters (YouTube, Reddit, Social, Articles, Generic) + debounced `MutationObserver` + SPA navigation detection.
- **FR-02:** Text normalization, fingerprinting, and element tracking to avoid duplicate analysis.
- **FR-03:** Container-scoped spoiler blur overlay preserving webpage layout with Reveal, Keep Hidden, and Report Feedback controls.
- **FR-04:** Compact MV3 Popup, Options, Context Menu, and `chrome.storage` sync resilient to service worker suspension.
- **FR-05:** Offline/degraded fallback detector with honest UI status reporting and non-sensitive sync queuing.
- **FR-06:** Secure authentication, session/token handling, and server-side RBAC.
- **FR-07:** Server-side TMDB metadata search, season/episode lookup, and resilient fallback.
- **FR-08:** Watchlist and granular season/episode/completion progress tracking.
- **FR-09:** NLP preprocessing, NER, and narrative feature extraction.
- **FR-10:** ML training/evaluation (TF-IDF + LogReg, MultinomialNB, LinearSVC/SVM, transformer exploration) with severity (`Non-Spoiler`, `Potential Spoiler`, `Major Spoiler`) and category labels (`Plot Twist`, `Character Death`, `Ending Revelation`, `Identity Revelation`, `Episode Revelation`).
- **FR-11:** Progress-aware Protection Policy Engine separating spoiler classification from user relevance.
- **FR-12:** Privacy-first detection analytics and user feedback loop.
- **FR-13:** Companion React Web App (12 pages) backed dynamically by FastAPI.
- **FR-14:** Admin Web Console (7 pages) with RBAC and live monitoring.

## 5. Non-Functional Requirements Summary
- **Performance:** Debounced DOM observation, batched detection requests, Redis/local cache deduplication, sub-500ms batch inference target on CPU.
- **Security:** HTTPS, Argon2/bcrypt hashing, JWT/session validation, RBAC on every protected route, rate limiting, strict CSP, minimal MV3 permissions, XSS-safe Shadow DOM overlays.
- **Privacy:** Consent tracking, zero unnecessary raw webpage text storage, user-triggered data deletion, PostgreSQL RLS, immutable audit trails.
- **ML Integrity:** Leak-free split pipelines, real evaluation reports, calibrated probability thresholds, versioned model artifacts.
