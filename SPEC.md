# Room — System Specification & Architecture

**Tagline:** *Shared money, shared clarity.*  
**Target:** A private expense space strictly between two people (Manager & Checker).

---

## 1. Roles & Permissions

| Capability | Manager | Checker |
| :--- | :---: | :---: |
| Create Room & generate 72h single-use invite | Yes | No |
| Add Income / Expense entry with receipts | Yes | No |
| Edit entry (creates version, resets to "New") | Yes | No |
| Soft-delete entry (requires reason) | Yes | No |
| Mark entry as "Looks good" (Seen) | No | Yes |
| Ask question on entry / Comment | Yes | Yes |
| Mark question as "Answered" | Yes | Yes |
| Send text & photo messages in Chat | Yes | Yes |
| View Media gallery, Reports, CSV export | Yes | Yes |

---

## 2. Screens & UI Flow

The app follows a calm notebook aesthetic: neutral palette, 8px max radius, 1px hairline borders (`#E2E2E5`), Inter/Geist typography with tabular numerals (`₹1,23,456.00`), mobile-first bottom tab bar and 720px centered desktop column.

Tabs: **Timeline · Media · More**

1. **Authentication**
   - `/login` & `/register`: Clean single-column form with subtle labels, Argon2id auth, rate-limited.
   - `/join/:inviteCode`: Room invite acceptance screen. Shows room name and inviting friend's name; expires in 72h or upon single use.

2. **Room Header (Persistent Across Tabs)**
   - Room title & role badge (`Manager` or `Checker`).
   - Dynamic balance in tabular ₹ (calculated server-side from opening balance + Σ income − Σ expenses in integer paise).
   - Monthly summary line: `+₹XX,XXX in / −₹XX,XXX out this month`.
   - Notification bell with unread indicator & room settings trigger.

3. **Tab 1: Timeline (`/room/timeline`) — Unified Money & Chat Stream**
   - Single chronological stream (oldest at top, newest at bottom, automatically scrolls to bottom).
   - **Filter chip row at top**: `All · Entries · Needs reply` for quick focus.
   - **Day separators**: "Today", "Yesterday", "12 Mar".
   - **Unread line marker**: "2 new" when returning to the room.
   - **Stream items**:
     1. **Message**: Text from either person. Sent = `#1F1F23` (right-aligned, white text); Received = `#EFEFF1` (left-aligned, `#1F1F23` text). Delivered & seen ticks.
     2. **Photo message**: 1 to 6 images in a clean grid (1, 2, 3, 4+ with "+N"). Tap opens full-screen swipeable lightbox.
     3. **Entry card**: Centred, full-width white card (`#FFFFFF`, 1px `#E2E2E5` border, 8px radius):
        - Description, category, date.
        - Tabular amount with arrow glyph and sign (`+₹2,000.00` / `−₹1,240.00`).
        - Receipt thumbnail if attached.
        - Status line: `New · Seen · Question · Answered`.
        - "Edited" tag with one-tap history view.
        - Removed cards show muted note: `Removed by Manager: <reason>`.
     4. **System lines**: Centred, quiet grey text ("Alex asked a question", "Sam answered", "Entry edited, back to New").
   - **Bottom Composer**:
     - Text field, photo button (multi-select, up to 6 images), send button.
     - **Manager only "+ button"**: Opens bottom sheet with "Add income" and "Add expense" (amount in paise, category, description, date, note, receipt).
     - Keeps draft text if closed; optimistic send with idempotency key.
   - **Detail Sheet (Tapping an Entry Card)**:
     - Full transaction fields, receipt lightbox, edit history.
     - **Discussion Thread**: Questions and replies tagged specifically to this entry.
     - Checker actions: "Looks good" (Seen), "Ask a question".
     - Manager actions: Edit entry, Soft-delete with reason, Answer question.

4. **Tab 2: Media Gallery (`/room/media`)**
   - Quiet, chronological masonry/grid of all photos.
   - Filter pills: `All`, `Receipts only`, `Chat photos only`.
   - Tap to open high-res lightbox with metadata.

5. **Tab 3: More (`/room/more`)**
   - **Reports**: Monthly breakdown (In vs Out net delta), Spending by Category (sorted horizontal bar list with % and ₹).
   - **Activity Feed**: Append-only audit trail ("Alex added Groceries ₹1,240", "Sam marked as Looks good").
   - **CSV Export**: Clean download of room transactions with UTF-8 BOM.
   - **Room Settings**: Invite link generator (Manager only, 72h expiry), theme switch, logout.

---

## 3. Data Model & Schema

All monetary values are stored in integer paise (`BIGINT` or `INTEGER`) to prevent floating-point rounding errors.

```sql
-- Users & Authentication
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    hashed_password VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Rooms (Strictly 2 members)
CREATE TABLE rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    currency VARCHAR(3) DEFAULT 'INR',
    opening_balance_paise BIGINT DEFAULT 0,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TYPE room_role AS ENUM ('MANAGER', 'CHECKER');

CREATE TABLE room_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role room_role NOT NULL,
    joined_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(room_id, user_id)
);

-- Invites (Single-use, 72 hours expiration)
CREATE TABLE room_invites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
    invite_code VARCHAR(64) UNIQUE NOT NULL,
    role room_role DEFAULT 'CHECKER',
    expires_at TIMESTAMPTZ NOT NULL,
    used_by UUID REFERENCES users(id),
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Categories (Scoped per room)
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
    name VARCHAR(50) NOT NULL,
    icon VARCHAR(30) DEFAULT 'tag',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(room_id, name)
);

-- Entries (Income / Expense)
CREATE TYPE entry_type AS ENUM ('EXPENSE', 'INCOME');
CREATE TYPE entry_status AS ENUM ('NEW', 'SEEN', 'QUESTION', 'ANSWERED');

CREATE TABLE entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    created_by UUID REFERENCES users(id),
    entry_type entry_type NOT NULL,
    amount_paise BIGINT NOT NULL,          -- Integer paise (e.g., 10000 = ₹100.00)
    description VARCHAR(255) NOT NULL,
    entry_date DATE NOT NULL,
    notes TEXT,
    status entry_status DEFAULT 'NEW',
    is_deleted BOOLEAN DEFAULT FALSE,
    deleted_reason TEXT,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Entry Version History (For non-silent edits)
CREATE TABLE entry_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_id UUID REFERENCES entries(id) ON DELETE CASCADE,
    version_number INT NOT NULL,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    entry_type entry_type NOT NULL,
    amount_paise BIGINT NOT NULL,
    description VARCHAR(255) NOT NULL,
    entry_date DATE NOT NULL,
    notes TEXT,
    edited_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Entry Check Actions & Questions
CREATE TYPE check_action AS ENUM ('SEEN', 'QUESTION', 'ANSWER');

CREATE TABLE entry_checks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_id UUID REFERENCES entries(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id),
    action check_action NOT NULL,
    comment TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ordered Feed Table for Unified Timeline
CREATE TYPE timeline_kind AS ENUM ('MESSAGE', 'PHOTO', 'ENTRY', 'SYSTEM');

CREATE TABLE timeline_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE NOT NULL,
    kind timeline_kind NOT NULL,
    sender_id UUID REFERENCES users(id) ON DELETE SET NULL,
    ref_entry_id UUID REFERENCES entries(id) ON DELETE CASCADE,
    ref_message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
    reply_to_item_id UUID REFERENCES timeline_items(id) ON DELETE SET NULL,
    body TEXT,                           -- Message text or immutable system summary
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    delivered_at TIMESTAMPTZ,
    seen_at TIMESTAMPTZ,
    idempotency_key VARCHAR(64),
    UNIQUE(room_id, idempotency_key)
);

CREATE INDEX idx_timeline_keyset ON timeline_items (room_id, created_at DESC, id DESC);

-- Media & Attachments (Receipts & Chat images)
CREATE TYPE media_source AS ENUM ('RECEIPT', 'CHAT');

CREATE TABLE media_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
    uploaded_by UUID REFERENCES users(id),
    source media_source NOT NULL,
    storage_key VARCHAR(255) NOT NULL,
    thumbnail_key VARCHAR(255),
    original_filename VARCHAR(255),
    mime_type VARCHAR(50) NOT NULL,
    file_size_bytes INT NOT NULL,
    width INT,
    height INT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Link Entries to Receipt Media
CREATE TABLE entry_receipts (
    entry_id UUID REFERENCES entries(id) ON DELETE CASCADE,
    media_id UUID REFERENCES media_files(id) ON DELETE CASCADE,
    PRIMARY KEY(entry_id, media_id)
);

-- Chat Messages
CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES users(id),
    message_text TEXT,
    reply_to_id UUID REFERENCES messages(id) ON DELETE SET NULL,
    entry_ref_id UUID REFERENCES entries(id) ON DELETE SET NULL, -- "Re: Groceries ₹1,240"
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE message_attachments (
    message_id UUID REFERENCES messages(id) ON DELETE CASCADE,
    media_id UUID REFERENCES media_files(id) ON DELETE CASCADE,
    PRIMARY KEY(message_id, media_id)
);

-- Message Delivery / Read State
CREATE TABLE message_reads (
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    last_read_message_id UUID REFERENCES messages(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY(room_id, user_id)
);

-- Activity Events (Append-only audit trail)
CREATE TABLE activity_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES users(id),
    event_type VARCHAR(50) NOT NULL,
    description TEXT NOT NULL,
    entry_id UUID REFERENCES entries(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Notifications
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
    recipient_id UUID REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    body TEXT NOT NULL,
    entry_id UUID REFERENCES entries(id) ON DELETE CASCADE,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 4. Security & Isolation Rules

1. **Strict Room-Scoped Access**: Every single database query for entries, categories, messages, media, and activities includes `WHERE room_id = :current_room_id` and verifies membership in `room_members`. Cross-room enumeration tests will verify this.
2. **Server-Side Role Enforcement**:
   - `MANAGER`: Write access to entries and entry receipts.
   - `CHECKER`: Read access to entries, write access to entry checks (`SEEN`, `QUESTION`), chat messages, and answers. Any attempt by a `CHECKER` to `POST /entries`, `PUT /entries/*`, or `DELETE /entries/*` rejects with `403 Forbidden`.
3. **Integer Money Math**: All balances and summaries are aggregated in SQL as `COALESCE(SUM(amount_paise), 0)` filtered by `is_deleted = FALSE`.
4. **Image Handling**:
   - File type validation via magic bytes (Pillow / python-magic: JPEG, PNG, WebP, HEIC).
   - Max 10MB limit.
   - EXIF metadata (specifically GPS coordinates) stripped via Pillow before persisting to S3/MinIO.
   - Signed, expiring URLs (15 minutes expiry) served only after verifying Room membership.
5. **Session Security**: Argon2id password hashing, HttpOnly `SameSite=Lax` cookies, CSRF protection, and rate limiting on `/auth/login` and `/rooms/invites`.
