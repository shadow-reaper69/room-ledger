# Room — Shared money, shared clarity.

A calm, private shared expense space built strictly for two friends.

One person manages the numbers and uploads receipts (**Manager**); the other sees everything clearly, asks questions, comments, and marks items as seen (**Checker**). It is not a bank, not a payment app, and not an automated AI tracker — it is an intentional, private ledger and communication space.

---

## Key Features

- **Strictly 2 People per Room**: 1 Manager + 1 Checker joined through a private, single-use 72-hour invite link. No public pages.
- **Server-Side Whole Paise Arithmetic**: Balances are calculated dynamically in integer paise (`opening_balance + total_income − total_expense`). Never floating-point inaccuracies, never stored independently.
- **Plain, Human Status Transitions**: `New` → `Seen`, `Question` → `Answered`. "Seen" means looked at, not approved.
- **Non-Silent Edits & Soft Deletes**: Editing an entry resets its status to "New" and shows "Edited" with complete version history one tap away. Deleting an entry is a soft-hide requiring a reason.
- **Contextual 1-to-1 Chat**: Direct real-time messaging over WebSocket (with automatic polling fallback), multi-photo sharing, and **entry cards** (`Re: Groceries ₹1,240`) anchoring discussions directly to line items.
- **Media Gallery**: Quiet chronological gallery of all receipts and chat images with filters.
- **Reports & Export**: Monthly in vs. out breakdown, spending by category sorted by amount with proportions, and one-click CSV export with UTF-8 BOM for Excel.
- **Minimal Shady Grey & White Design**: Strict neutral palette (`#FFFFFF`, `#F7F7F8`, `#1F1F23`, `#E2E2E5`), Inter/Geist typography with tabular numerals (`₹1,23,456.00`), mobile-first bottom tab bar and 720px centered desktop column.

---

## Tech Stack

- **Backend**: Python 3.11+, FastAPI, SQLAlchemy 2.0 (async), Pydantic v2, PostgreSQL / SQLite (aiosqlite).
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons.
- **Realtime**: WebSockets with auto-reconnect and 4-second HTTP polling fallback.
- **Security**: Argon2id password hashing, HttpOnly secure cookies, CSRF protection, image EXIF stripping (Pillow), and strict database-level Room isolation.

---

## Running Locally

### 1. Backend

```bash
# Create and activate virtual environment
python -m venv venv
.\venv\Scripts\activate   # Windows (or source venv/bin/activate on Linux/Mac)

# Install dependencies
pip install -r backend/requirements.txt
pip install greenlet email-validator

# Run backend server on port 8080
uvicorn backend.app.main:app --reload --port 8080
```

Backend will be live at `http://localhost:8080`.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend will be live at `http://localhost:3333` (proxied to backend on 8080).

---

## Running with Docker Compose

To run PostgreSQL, MinIO, Backend, and Frontend all together:

```bash
docker compose up --build
```

- Frontend: `http://localhost:3333`
- Backend API: `http://localhost:8000`
- MinIO Console: `http://localhost:9001` (user: `minioadmin`, pass: `minioadminpassword2026`)

---

## Running Automated Tests

Run the test suite verifying balance math, role permissions, room isolation, image upload validation, and status transitions:

```bash
$env:PYTHONPATH="."
.\venv\Scripts\pytest backend/tests/ -v
```

All 6 integration tests cover Slices 1, 2, and 3:
1. `test_auth_and_rooms` — Registration, login, room creation, single-use 72h invite, and 2-person limit.
2. `test_entries_and_balance_math` — Manager expense/income creation, dynamic integer paise math, Checker write block (403), edit versioning, and soft-delete with reason.
3. `test_image_receipt_upload_and_security` — EXIF stripping, thumbnail generation, and multi-tenant room isolation.
4. `test_seen_question_answer_flow` — `New` → `Seen`, question asking, answering, and status reset on edit.
5. `test_chat_with_entry_ref_and_reply` — Message thread, replies, and entry card anchoring.
6. `test_reports_and_csv_export` — Monthly cash flow aggregation, category spending proportions, and CSV export.

---

## Dev Seed Data

To quickly seed a realistic test room:
Make a `POST` request to `http://localhost:8000/api/dev/seed` or use the dev seeder.
Credentials:
- **Manager**: `alex@room.local` / `Password123!`
- **Checker**: `sam@room.local` / `Password123!`
- **Room**: "Flat 402, Indiranagar"
