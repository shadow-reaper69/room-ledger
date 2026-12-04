import asyncio
import pytest
from datetime import datetime, timedelta, timezone, date
from sqlalchemy import update

from backend.app.config import Settings, DEFAULT_SECRET_KEY, settings
from backend.app.main import create_app
from backend.app.models.room import RoomInvite
from backend.tests.conftest import TestSessionLocal


@pytest.mark.asyncio
async def test_logged_out_friend_registers_and_joins_as_checker(client):
    """Logged-out friend opens /join/CODE -> checks invite -> registers -> joins -> lands in room as Checker."""
    # Manager registers & creates room
    res_m = await client.post("/api/auth/register", json={
        "email": "mgr_e2e@test.com",
        "password": "Password123!",
        "full_name": "Meera Manager"
    })
    assert res_m.status_code == 200
    m_cookie = res_m.cookies.get("room_session")

    res_room = await client.post(
        "/api/rooms",
        json={"name": "Indiranagar House", "opening_balance_paise": 250000},
        cookies={"room_session": m_cookie}
    )
    assert res_room.status_code == 201
    room = res_room.json()
    room_id = room["id"]

    # Create 8-char invite
    res_inv = await client.post(
        f"/api/rooms/{room_id}/invites",
        cookies={"room_session": m_cookie}
    )
    assert res_inv.status_code == 200
    invite_code = res_inv.json()["invite_code"]
    assert len(invite_code) == 8

    # Unauthenticated friend inspects invite details
    res_details = await client.get(f"/api/invites/{invite_code}")
    assert res_details.status_code == 200
    details = res_details.json()
    assert details["is_valid"] is True
    assert details["status"] == "VALID"
    assert details["room_name"] == "Indiranagar House"
    assert details["inviter_name"] == "Meera Manager"

    # Friend registers on the join page and automatically calls joinRoom(code)
    res_f = await client.post("/api/auth/register", json={
        "email": "ravi_e2e@test.com",
        "password": "Password123!",
        "full_name": "Ravi Friend"
    })
    assert res_f.status_code == 200
    f_cookie = res_f.cookies.get("room_session")

    res_join = await client.post(
        f"/api/invites/{invite_code}/join",
        cookies={"room_session": f_cookie}
    )
    assert res_join.status_code == 200
    joined = res_join.json()
    assert joined["id"] == room_id
    assert joined["current_user_role"] == "CHECKER"
    assert len(joined["members"]) == 2

    # Timeline contains "{name} joined" system line
    res_tl = await client.get(
        f"/api/rooms/{room_id}/timeline",
        cookies={"room_session": m_cookie}
    )
    assert res_tl.status_code == 200
    tl_items = res_tl.json()["items"]
    assert len(tl_items) == 1
    assert tl_items[0]["kind"] == "SYSTEM"
    assert tl_items[0]["body"] == "Ravi Friend joined"


@pytest.mark.asyncio
async def test_registered_user_with_unrelated_room_joins_and_orders_rooms(client):
    """Registered user with an unrelated room joins via invite and sees the invited room first."""
    # User A creates Room 1
    res_a = await client.post("/api/auth/register", json={
        "email": "usera_multi@test.com",
        "password": "Password123!",
        "full_name": "User A"
    })
    a_cookie = res_a.cookies.get("room_session")

    res_r1 = await client.post(
        "/api/rooms",
        json={"name": "User A Solo Room", "opening_balance_paise": 0},
        cookies={"room_session": a_cookie}
    )
    assert res_r1.status_code == 201
    room1_id = res_r1.json()["id"]

    # User B creates Room 2 and invites User A
    res_b = await client.post("/api/auth/register", json={
        "email": "userb_multi@test.com",
        "password": "Password123!",
        "full_name": "User B"
    })
    b_cookie = res_b.cookies.get("room_session")

    res_r2 = await client.post(
        "/api/rooms",
        json={"name": "Invited Room B", "opening_balance_paise": 50000},
        cookies={"room_session": b_cookie}
    )
    assert res_r2.status_code == 201
    room2_id = res_r2.json()["id"]

    res_inv = await client.post(
        f"/api/rooms/{room2_id}/invites",
        cookies={"room_session": b_cookie}
    )
    code = res_inv.json()["invite_code"]

    # User A joins Room 2
    res_join = await client.post(
        f"/api/invites/{code}/join",
        cookies={"room_session": a_cookie}
    )
    assert res_join.status_code == 200
    assert res_join.json()["id"] == room2_id
    assert res_join.json()["current_user_role"] == "CHECKER"

    # GET /api/rooms returns both rooms, ordered most recently joined first
    res_rooms = await client.get("/api/rooms", cookies={"room_session": a_cookie})
    assert res_rooms.status_code == 200
    rooms = res_rooms.json()
    assert len(rooms) == 2
    assert rooms[0]["id"] == room2_id
    assert rooms[1]["id"] == room1_id


@pytest.mark.asyncio
async def test_invite_error_states_and_concurrency_guard(client):
    """Expired, reused, revoked, already-member, and second-Checker invites return distinct errors."""
    res_m = await client.post("/api/auth/register", json={
        "email": "m_err@test.com",
        "password": "Password123!",
        "full_name": "Manager Err"
    })
    m_cookie = res_m.cookies.get("room_session")

    res_c1 = await client.post("/api/auth/register", json={
        "email": "c1_err@test.com",
        "password": "Password123!",
        "full_name": "Checker 1"
    })
    c1_cookie = res_c1.cookies.get("room_session")

    res_c2 = await client.post("/api/auth/register", json={
        "email": "c2_err@test.com",
        "password": "Password123!",
        "full_name": "Checker 2"
    })
    c2_cookie = res_c2.cookies.get("room_session")

    res_room = await client.post(
        "/api/rooms",
        json={"name": "Guard Test Room", "opening_balance_paise": 0},
        cookies={"room_session": m_cookie}
    )
    room_id = res_room.json()["id"]

    # 1. Reuse active invite when regenerate=false
    inv1 = (await client.post(f"/api/rooms/{room_id}/invites", cookies={"room_session": m_cookie})).json()
    inv1_again = (await client.post(f"/api/rooms/{room_id}/invites", cookies={"room_session": m_cookie})).json()
    assert inv1["invite_code"] == inv1_again["invite_code"]

    # 2. Regenerate revokes old invite (wrong-state)
    inv2 = (await client.post(f"/api/rooms/{room_id}/invites?regenerate=true", cookies={"room_session": m_cookie})).json()
    assert inv2["invite_code"] != inv1["invite_code"]

    res_revoked_check = await client.get(f"/api/invites/{inv1['invite_code']}")
    assert res_revoked_check.status_code == 200
    assert res_revoked_check.json()["is_valid"] is False
    assert res_revoked_check.json()["status"] == "REVOKED"

    res_revoked_join = await client.post(
        f"/api/invites/{inv1['invite_code']}/join",
        cookies={"room_session": c1_cookie}
    )
    assert res_revoked_join.status_code == 410
    assert "revoked" in res_revoked_join.json()["detail"].lower()

    # 3. Manager trying to join own active invite -> already-member (409)
    res_self_join = await client.post(
        f"/api/invites/{inv2['invite_code']}/join",
        cookies={"room_session": m_cookie}
    )
    assert res_self_join.status_code == 409
    assert "already a member" in res_self_join.json()["detail"].lower()

    # 4. Expired invite -> expired (410)
    async with TestSessionLocal() as session:
        await session.execute(
            update(RoomInvite)
            .where(RoomInvite.invite_code == inv2["invite_code"])
            .values(expires_at=datetime.now(timezone.utc) - timedelta(hours=1))
        )
        await session.commit()

    res_exp_check = await client.get(f"/api/invites/{inv2['invite_code']}")
    assert res_exp_check.json()["status"] == "EXPIRED"
    res_exp_join = await client.post(
        f"/api/invites/{inv2['invite_code']}/join",
        cookies={"room_session": c1_cookie}
    )
    assert res_exp_join.status_code == 410
    assert "expired" in res_exp_join.json()["detail"].lower()

    # 5. Concurrent join race guard: issue inv3, try joining with c1 and c2 simultaneously
    inv3 = (await client.post(f"/api/rooms/{room_id}/invites?regenerate=true", cookies={"room_session": m_cookie})).json()
    r_c1, r_c2 = await asyncio.gather(
        client.post(f"/api/invites/{inv3['invite_code']}/join", cookies={"room_session": c1_cookie}),
        client.post(f"/api/invites/{inv3['invite_code']}/join", cookies={"room_session": c2_cookie}),
    )
    statuses = sorted([r_c1.status_code, r_c2.status_code])
    assert statuses[0] == 200
    assert statuses[1] in (409, 410)

    # 6. Reused invite returns distinct error
    res_reused = await client.post(
        f"/api/invites/{inv3['invite_code']}/join",
        cookies={"room_session": c2_cookie}
    )
    assert res_reused.status_code == 410
    assert "already been used" in res_reused.json()["detail"].lower()

    # 7. Manually inserted unused invite on a full room returns full (409)
    async with TestSessionLocal() as session:
        session.add(RoomInvite(
            room_id=room_id,
            invite_code="FULLTEST",
            expires_at=datetime.now(timezone.utc) + timedelta(hours=10)
        ))
        await session.commit()

    res_full = await client.post(
        "/api/invites/FULLTEST/join",
        cookies={"room_session": c2_cookie if r_c1.status_code == 200 else c1_cookie}
    )
    assert res_full.status_code == 409
    assert "full" in res_full.json()["detail"].lower()


@pytest.mark.asyncio
async def test_dev_seed_disabled_and_secret_key_enforced_in_production(client, monkeypatch):
    """/api/dev/seed returns 404 when ENV=production, and default SECRET_KEY or SQLite refuses to start."""
    # Refuses to start with default SECRET_KEY in production
    bad_cfg = Settings(
        ENV="production",
        SECRET_KEY=DEFAULT_SECRET_KEY,
        DATABASE_URL="postgresql://user:pass@aws-1-ap-southeast-2.pooler.supabase.com:6543/postgres?sslmode=require",
    )
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        create_app(bad_cfg)

    # Refuses to start with SQLite in production (ephemeral container disks wipe SQLite data)
    sqlite_prod_cfg = Settings(
        ENV="production",
        SECRET_KEY="a-very-secure-production-secret-key-xyz",
        DATABASE_URL="sqlite+aiosqlite:///room.db",
    )
    with pytest.raises(RuntimeError, match="SQLite"):
        create_app(sqlite_prod_cfg)

    # Normalizes unencoded '@' in password and sslmode=require cleanly
    from backend.app.config import normalize_database_url
    normalized = normalize_database_url(
        "postgresql://postgres.ref:my@pass@aws-1-ap-southeast-2.pooler.supabase.com:6543/postgres?sslmode=require&pgbouncer=true"
    )
    assert normalized == "postgresql+asyncpg://postgres.ref:my%40pass@aws-1-ap-southeast-2.pooler.supabase.com:6543/postgres?ssl=require"

    # Starts cleanly with custom SECRET_KEY and Postgres DATABASE_URL in production and dev router is not mounted (404)
    prod_cfg = Settings(
        ENV="production",
        SECRET_KEY="a-very-secure-production-secret-key-xyz",
        DATABASE_URL="postgresql://user:pass@aws-1-ap-southeast-2.pooler.supabase.com:6543/postgres?sslmode=require",
    )
    prod_app = create_app(prod_cfg)
    assert not any(getattr(r, "path", "").startswith("/api/dev") for r in prod_app.routes)

    from httpx import AsyncClient, ASGITransport
    async with AsyncClient(transport=ASGITransport(app=prod_app), base_url="http://test") as prod_client:
        res_prod_seed = await prod_client.post("/api/dev/seed")
        assert res_prod_seed.status_code == 404

    # Also refuses directly on the active client when settings.ENV == production
    monkeypatch.setattr(settings, "ENV", "production")
    res_seed = await client.post("/api/dev/seed")
    assert res_seed.status_code == 404


@pytest.mark.asyncio
async def test_checker_cannot_create_edit_or_hide_entries_on_any_endpoint(client):
    """Checker is strictly blocked (403) from creating, editing, deleting entries, categories, or invites."""
    res_m = await client.post("/api/auth/register", json={
        "email": "m_perm@test.com",
        "password": "Password123!",
        "full_name": "Manager Perm"
    })
    m_cookie = res_m.cookies.get("room_session")

    res_c = await client.post("/api/auth/register", json={
        "email": "c_perm@test.com",
        "password": "Password123!",
        "full_name": "Checker Perm"
    })
    c_cookie = res_c.cookies.get("room_session")

    room = (await client.post(
        "/api/rooms",
        json={"name": "Perm Room", "opening_balance_paise": 0},
        cookies={"room_session": m_cookie}
    )).json()
    room_id = room["id"]
    cat_id = room["categories"][0]["id"]

    inv_code = (await client.post(
        f"/api/rooms/{room_id}/invites",
        cookies={"room_session": m_cookie}
    )).json()["invite_code"]

    await client.post(f"/api/invites/{inv_code}/join", cookies={"room_session": c_cookie})

    # Manager creates an entry
    entry = (await client.post(
        f"/api/rooms/{room_id}/entries",
        json={
            "entry_type": "EXPENSE",
            "amount_paise": 10000,
            "description": "Electricity",
            "entry_date": str(date.today()),
            "category_id": cat_id
        },
        cookies={"room_session": m_cookie}
    )).json()
    entry_id = entry["id"]

    # Checker tries to create entry
    r_create = await client.post(
        f"/api/rooms/{room_id}/entries",
        json={
            "entry_type": "EXPENSE",
            "amount_paise": 5000,
            "description": "Sneaky expense",
            "entry_date": str(date.today()),
            "category_id": cat_id
        },
        cookies={"room_session": c_cookie}
    )
    assert r_create.status_code == 403

    # Checker tries to edit entry
    r_edit = await client.put(
        f"/api/rooms/{room_id}/entries/{entry_id}",
        json={"amount_paise": 1},
        cookies={"room_session": c_cookie}
    )
    assert r_edit.status_code == 403

    # Checker tries to hide/delete entry
    r_del = await client.request(
        "DELETE",
        f"/api/rooms/{room_id}/entries/{entry_id}",
        json={"reason": "Sneaky hide"},
        cookies={"room_session": c_cookie}
    )
    assert r_del.status_code == 403

    # Checker tries to create category
    r_cat = await client.post(
        f"/api/rooms/{room_id}/categories",
        json={"name": "Hidden"},
        cookies={"room_session": c_cookie}
    )
    assert r_cat.status_code == 403

    # Checker tries to create invite
    r_inv = await client.post(
        f"/api/rooms/{room_id}/invites",
        cookies={"room_session": c_cookie}
    )
    assert r_inv.status_code == 403
