# Shelf-Rakshak

Inventory expiry & distributor return-window tracker for retail & pharmacy shops.

## Run
### Backend
    cd backend && python3 -m venv .venv && source .venv/bin/activate
    pip install -r requirements.txt && cp .env.example .env
    # OCR also needs the Tesseract binary: brew install tesseract (macOS) or sudo apt install tesseract-ocr
    uvicorn app.main:app --reload      # docs: http://localhost:8000/docs
    pytest -q

### Frontend
    cd frontend && npm install && npm run dev   # http://localhost:5173 (proxies /api to :8000)

## Features Implemented (Prototype)
- **Authentication & Shop Isolation**: Registration, JWT login (`Login`), per-shop data isolation.
- **Dashboard**: KPI tiles (clickable to filtered inventory), priority alerts (clickable to batch edit), estimated eligible distributor credit, recent activity, and one-click **Load sample demo data** (`POST /api/demo/seed` in development mode).
- **Inventory**: Search, status/return-state/distributor filters, pagination, inline **Record return** & **Delete** confirmation, and edit links.
- **Add / Edit Product**: Manual entry and camera/photo OCR scan (`/api/scan`) with explicit expiry confirmation.
- **Distributors & Policies**: Create, edit, and delete distributors with return window policies (`window_open_days`, `cutoff_days`).
- **Reminders & Notification Logs**: Scheduled reminders, manual dev trigger (`Run due reminders`), and notification history table.
- **Reports**: Date-filtered return credit metrics, stock value by category bar chart, and **Download CSV** export.
- **Settings & Contact Verification**: Reminder lead times, channel toggles (Email/SMS/WhatsApp), and development-mode 6-digit OTP verification.

## Migrations (Alembic)
    cd backend && alembic revision --autogenerate -m "init" && alembic upgrade head
For a fresh local dev DB, `create_all` runs on startup; delete `shelf_rakshak.db` if you pulled model changes.

## Development Notes
- Notifications are simulated in development (`NOTIFICATION_MODE=development`) and marked `simulated`.
- Contact verification returns `dev_code` in the API response during development. A real provider must replace `DevProvider` before production.
- Background scheduler runs every `SCHEDULER_INTERVAL_SECONDS` (0 disables); it only records simulated sends.
