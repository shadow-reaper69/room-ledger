# Room — Shared money, shared clarity.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/shadow-reaper69/room-ledger)

A calm, private shared expense space built strictly for two friends.

One person manages the numbers and uploads receipts (**Manager**); the other sees everything clearly, asks questions, comments, and marks items as seen (**Checker**). It is not a bank, not a payment app, and not an automated AI tracker — it is an intentional, private ledger and communication space.

---

## Key Features

- **Unified Room Timeline**: Messages, photo galleries, and money entry records in one continuous chronological stream.
- **Strictly 2 People per Room**: 1 Manager + 1 Checker joined through a private, single-use 72-hour invite link. No public pages.
- **Server-Side Whole Paise Arithmetic**: Balances are calculated dynamically in integer paise (`opening_balance + total_income − total_expense`). Never floating-point inaccuracies, never stored independently.
- **Plain, Human Status Transitions**: `New` → `Seen`, `Question` → `Answered`. "Seen" means looked at, not approved.
- **Non-Silent Edits & Soft Deletes**: Editing an entry resets its status to "New" and shows "Edited" with complete version history one tap away. Deleting an entry is a soft-hide requiring a reason.
- **Contextual 1-to-1 Chat & Discussion Threads**: Direct real-time messaging over WebSocket (with polling fallback), multi-photo sharing, and entry cards (`Re: Groceries ₹1,240`) anchoring discussions directly to line items.
- **Media Gallery**: Quiet chronological gallery of all receipts and chat images with filters.
- **Reports & Export**: Monthly in vs. out breakdown, spending by category sorted by amount with proportions, and one-click CSV export with UTF-8 BOM for Excel.
- **Minimal Shady Grey & White Design**: Strict neutral palette (`#FFFFFF`, `#F7F7F8`, `#1F1F23`, `#E2E2E5`), Inter/Geist typography with tabular numerals (`₹1,23,456.00`), mobile-first bottom tab bar and 720px centered desktop column.

---

## Tech Stack

- **Backend**: Python 3.11+, FastAPI, SQLAlchemy 2.0 (async), Pydantic v2, PostgreSQL / SQLite (`aiosqlite`).
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons.
- **Realtime**: WebSockets with auto-reconnect and HTTP polling fallback.
- **Security**: Argon2id password hashing, HttpOnly secure cookies, CSRF protection, image EXIF stripping (Pillow), and strict database-level Room isolation.

---

## 🚀 Deploying to Render

This repository includes a production-ready Render Blueprint specification ([render.yaml](file:///c:/Users/ASUS/Documents/projects%20and%20hackathons/ledger%20mate/render.yaml)) and build script ([build.sh](file:///c:/Users/ASUS/Documents/projects%20and%20hackathons/ledger%20mate/build.sh)).

### Option 1: Automatic Blueprint (Recommended)
1. Go to your [Render Dashboard](https://dashboard.render.com).
2. Click **New +** → **Blueprint**.
3. Connect your repository: `shadow-reaper69/room-ledger`.
4. Render will read `render.yaml` and automatically configure:
   - **room-db**: Managed PostgreSQL instance (free plan).
   - **room-app**: Python Web Service building both the React frontend and FastAPI backend into a single unified deployment.
5. Click **Apply**. Once built, your app will be live at `https://room-app.onrender.com`!

### Option 2: Manual Web Service Setup
If creating a standalone Web Service on Render:
1. **New +** → **Web Service** → Connect `shadow-reaper69/room-ledger`.
2. **Environment**: `Python`
3. **Build Command**: `./build.sh`
4. **Start Command**: `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`
5. **Environment Variables**:
   - `DATABASE_URL`: Your PostgreSQL connection string (Render auto-injects from PostgreSQL database).
   - `SECRET_KEY`: A random secret string (e.g., generated in Render).
   - `STORAGE_TYPE`: `local` (or `s3` for AWS/Cloudflare R2).

---

## Dev Seed & Demo Accounts

The database comes pre-seeded with test users:
- **Manager**: `alex@room.app` / `Password123!`
- **Checker**: `sam@room.app` / `Password123!`
- **Room**: "Flat 402, Indiranagar"

On the login screen, click the **Alex (Manager)** or **Sam (Checker)** chips to test instantly.

To re-seed test data at any time, send a POST request to `/api/dev/seed`.

---

## Running Locally

### 1. Backend

```bash
# Create and activate virtual environment
python -m venv venv
.\venv\Scripts\activate   # Windows (or source venv/bin/activate on Linux/Mac)

# Install dependencies
pip install -r requirements.txt

# Run backend server on port 8000
uvicorn backend.app.main:app --reload --port 8000
```

Backend will be live at `http://127.0.0.1:8000`.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend will be live at `http://localhost:3333` (proxied to backend on 8000).

---

## Running Automated Tests

Run the test suite verifying balance math, role permissions, room isolation, image upload validation, timeline feed, and status transitions:

```bash
.\venv\Scripts\pytest backend/tests/ -v
```

All 8 integration test suites passing:
1. `test_auth_and_rooms` — Registration, login, room creation, single-use 72h invite, and 2-person limit.
2. `test_entries_and_balance_math` — Manager expense/income creation, dynamic integer paise math, Checker write block (403), edit versioning, and soft-delete with reason.
3. `test_image_receipt_upload_and_security` — EXIF stripping, thumbnail generation, and multi-tenant room isolation.
4. `test_seen_question_answer_flow` — `New` → `Seen`, question asking, answering, and status reset on edit.
5. `test_chat_with_entry_ref_and_reply` — Message thread, replies, and entry card anchoring.
6. `test_reports_and_csv_export` — Monthly cash flow aggregation, category spending proportions, and CSV export.
7. `test_timeline_stream_and_idempotency` — Unified timeline feed, item idempotency, and status updates.
8. `test_timeline_keyset_pagination_and_filters` — Keyset cursor pagination and filter chips (`all`, `entries`, `needs_reply`).
