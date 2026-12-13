# Anti-Spoilix — Installation & Deployment Guide

## 1. Run Locally with Chrome Extension Developer Mode
1. **Python Environment & Model Training:**
   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt -r ai_engine/requirements.txt
   .\.venv\Scripts\python.exe -m ai_engine.training.train
   ```
2. **Start AI / NLP Inference API (`http://127.0.0.1:8001`):**
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn ai_engine.inference.main:app --host 127.0.0.1 --port 8001
   ```
3. **Start FastAPI Backend (`http://127.0.0.1:8000`, connected to `.env` Supabase PostgreSQL):**
   ```powershell
   $env:PYTHONPATH = ".;backend"
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
   ```
4. **Build Chrome Extension Bundle (`extension/dist/`):**
   ```powershell
   npm.cmd install
   npm.cmd run build
   ```
5. **Load Unpacked in Google Chrome:**
   - Navigate to `chrome://extensions/`
   - Enable **Developer mode** (top right)
   - Click **Load unpacked** and select `d:\Minor Project\Anti-Spoilix AI\extension\dist`
   - Click the Anti-Spoilix icon in your Chrome toolbar to open the Popup.

## 2. Production Deployment Architecture
- **Chrome Extension:** Zip `extension/dist/` for Chrome Web Store distribution with production `apiBaseUrl`.
- **FastAPI Backend & AI Engine:** Deploy `infrastructure/docker/Dockerfile.backend` and `infrastructure/docker/Dockerfile.inference` on Render (or via `docker compose up -d`).
- **Database:** Supabase PostgreSQL initialized with `database/migrations/0001_supabase_all_in_one.sql`.
