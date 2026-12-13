# Anti-Spoilix

> **Browse. Watch. Read. Stay Spoiler-Free.**

Anti-Spoilix is a **Google Chrome Manifest V3 Extension** powered by a **FastAPI Backend**, a **Machine Learning / NLP Inference Engine**, and **Supabase PostgreSQL** for context-aware, viewing-progress-personalized spoiler detection and prevention.

## Project Structure
- `extension/` — Chromium Manifest V3 Extension (React + TypeScript + Vite: Popup, Options, Background Service Worker, Content Scripts, `MutationObserver`, Site Adapters, Shadow DOM Spoiler Overlay, Local Fallback)
- `backend/` — Python FastAPI API gateway, Auth/RBAC, Catalog (TMDB/TVMaze/iTunes), Watchlist & Progress, Protection Policy Engine, Analytics, Feedback
- `ai_engine/` — NLP preprocessing, entity/narrative analysis, TF-IDF + ML training/evaluation (`calibrated_linear_svm`), and Python Inference API
- `database/` — PostgreSQL schemas, RLS policies, seeds, and Supabase consolidated SQL
- `shared/` — Shared TypeScript types, constants, and API contracts
- `infrastructure/` — Dockerfiles, compose configs, integration scripts
- `docs/` — SRS, Architecture, System Design, Database, UI/UX, ML/NLP, Testing, Deployment, User Guide

## Quick Start (Chrome Developer Mode)
1. Start AI Inference API (`8001`): `.\.venv\Scripts\python.exe -m uvicorn ai_engine.inference.main:app --port 8001`
2. Start FastAPI Backend (`8000`): `$env:PYTHONPATH=".;backend"; .\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --port 8000`
3. Build Extension: `npm.cmd run build` (outputs `extension/dist/`)
4. Open `chrome://extensions/` → enable **Developer mode** → click **Load unpacked** → select `extension/dist`.
