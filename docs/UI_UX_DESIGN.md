# Anti-Spoilix — UI/UX Design System & Interface Specifications (Phase 03)

## 1. Visual Identity & Design Tokens
- **Brand:** Anti-Spoilix — *"Browse. Watch. Read. Stay Spoiler-Free."*
- **Theme:** Dark Modern Glassmorphism (`backdrop-filter: blur(12px)`) with crisp borders and violet/purple accents.

| Token | Hex Value | Usage |
| :--- | :--- | :--- |
| `--color-primary` | `#7C3AED` | Primary CTAs, active navigation, protection shield glow |
| `--color-secondary` | `#A855F7` | Gradient accents, badges, chart secondary series |
| `--color-bg` | `#0B1020` | Application canvas background |
| `--color-surface` | `#151A2E` | Cards, panels, modals, popup shell (`rgba(21, 26, 46, 0.85)`) |
| `--color-border` | `#303451` | 1px subtle dividers and glass borders |
| `--color-success` | `#22C55E` | Active protection, completed progress, healthy services |
| `--color-warning` | `#F59E0B` | Potential spoiler alert, local fallback mode indicator |
| `--color-danger` | `#EF4444` | Major spoiler alert, error states, destructive actions |
| `--color-text` | `#FFFFFF` | Primary typography (secondary muted: `#94A3B8`) |

- **Typography:** `Inter` / system sans-serif for UI, `JetBrains Mono` / monospace for model versions, hashes, and API latency metrics.

---

## 2. Designed Surfaces (10 Interfaces)

### 2.1 Chrome Extension Popup (`360px × 520px`, compact native card)
- **Header:** Anti-Spoilix Shield Logo + global protection master switch + Account Status pill (`Synced` / `Guest` / `Offline`).
- **Status Banner:** Current website domain + active site toggle (`Protected` / `Paused on this site`) + AI Engine status badge (`Context AI Active` vs `Local Fallback Active`).
- **Live Metrics Grid (3 compact tiles):** `Spoilers Detected`, `Spoilers Blocked`, `Pages Protected`.
- **Footer Actions:** Quick buttons to open **Options**, **Web Dashboard**, and **Analytics**.

### 2.2 Extension Options Page (Tabbed Full-Width Settings Shell)
- **Tabs:**
  1. **General Preferences:** Global enable, auto-blur behavior, context menu toggle, sync status.
  2. **Detection Sensitivity:** `Low`, `Medium`, `High` cards with clear explanation of thresholds.
  3. **ML / NLP Settings:** Backend URL, local fallback toggle, confidence threshold slider, batch size.
  4. **Website Management:** Per-domain mode (`Protect`, `Allowlist`, `Strict`) + quick add domain.
  5. **Custom Keywords:** Tag list of user-defined spoiler terms/character names.
  6. **Privacy Preferences:** Telemetry opt-in, clear local cache, sync queue status.
  7. **Appearance:** Blur intensity (`8px`–`20px`), overlay style, compact warning label toggle.

### 2.3 Spoiler Warning Overlay (Injected Shadow DOM)
- Applied strictly to the flagged post/comment/paragraph container (`filter: blur(12px); user-select: none;`).
- Centered glassmorphic floating pill over the blurred container:
  - Shield icon + Severity Badge (`Potential Spoiler` in `#F59E0B` or `Major Spoiler` in `#EF4444`).
  - Reason label (e.g., `Matched: Severance • Season 2` or `Narrative Plot Twist`).
  - Action buttons: **Reveal Once**, **Keep Hidden**, and **Report Incorrect** (sends feedback).
  - Re-hide floating chip appears at top-right if user clicks **Reveal Once**.

### 2.4 User Web Dashboard (`apps/web`)
- Collapsible sidebar navigation (`#151A2E` glass) + top header with user avatar & extension sync indicator.
- KPI cards: Protected Pages, Spoilers Blocked, Active Watchlist Titles, Current Model Accuracy/Status.
- Interactive Recharts area/bar trend of weekly detections + recent protected titles list + quick progress increment widgets.

### 2.5 Watchlist & Content Details
- Live TMDB search bar with poster/year/media type badges.
- Filter tabs (`All`, `Watching`, `Completed`, `Planned`).
- Content Details page displays metadata, season accordion, episode checklist, and one-click "Mark watched up to here" action.

### 2.6 Progress Management
- Dedicated Season/Episode stepper and progress bar per active show/movie/anime, immediately updating protection policy rules.

### 2.7 Analytics & Detection History
- Recharts visualizations: Daily detections vs blocks, Top protected websites, Category breakdown (`Plot Twist`, `Character Death`, `Ending`, etc.), Filterable Detection History table with timestamp, domain, category, action, and feedback button.

### 2.8 Admin Dashboard (`apps/admin`)
- RBAC-gated sidebar (`Overview`, `Users`, `Feedback`, `Model Monitoring`, `API Health`, `Audit Logs`, `System Settings`).
- Live health cards (`API`, `PostgreSQL`, `AI Inference`, `TMDB`, `Redis`), user growth, detection volume, false-positive rate monitor, feedback triage table (`Approve`, `Dismiss`, `Escalate to Dataset`).

### 2.9 Authentication (Login / Register)
- Centered glassmorphic card on `#0B1020` radial violet backdrop, clear inline validation, privacy consent checkbox on registration, and JWT session persistence.

### 2.10 Settings & Privacy
- Account profile editor, password update, protection policy sync, explicit privacy consent toggles, JSON data export, and "Delete All My Data" confirmation modal.
