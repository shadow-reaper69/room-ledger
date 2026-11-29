import pytest
import io
from PIL import Image
from datetime import date

async def create_manager_and_checker(client):
    res_m = await client.post("/api/auth/register", json={
        "email": "manager@test.com",
        "password": "Password123!",
        "full_name": "Alex Manager"
    })
    manager_cookie = res_m.cookies.get("room_session")

    res_c = await client.post("/api/auth/register", json={
        "email": "checker@test.com",
        "password": "Password123!",
        "full_name": "Sam Checker"
    })
    checker_cookie = res_c.cookies.get("room_session")

    # Manager creates room with ₹1,000 opening balance (100,000 paise)
    res_room = await client.post(
        "/api/rooms",
        json={"name": "Alex & Sam Apartment", "opening_balance_paise": 100000},
        cookies={"room_session": manager_cookie}
    )
    room = res_room.json()
    room_id = room["id"]
    category_id = room["categories"][0]["id"]

    # Manager invites checker
    res_inv = await client.post(
        f"/api/rooms/{room_id}/invites",
        cookies={"room_session": manager_cookie}
    )
    invite_code = res_inv.json()["invite_code"]

    # Checker joins
    await client.post(
        f"/api/invites/{invite_code}/join",
        cookies={"room_session": checker_cookie}
    )

    return {
        "manager_cookie": manager_cookie,
        "checker_cookie": checker_cookie,
        "room_id": room_id,
        "category_id": category_id,
        "invite_code": invite_code
    }

@pytest.mark.asyncio
async def test_auth_and_rooms(client):
    # 1. Register Manager
    res = await client.post("/api/auth/register", json={
        "email": "m1@test.com",
        "password": "Password123!",
        "full_name": "Alex Manager"
    })
    assert res.status_code == 200, res.text
    manager_data = res.json()
    assert manager_data["email"] == "m1@test.com"
    manager_cookie = res.cookies.get("room_session")
    assert manager_cookie is not None

    # 2. Register Checker
    res_checker = await client.post("/api/auth/register", json={
        "email": "c1@test.com",
        "password": "Password123!",
        "full_name": "Sam Checker"
    })
    assert res_checker.status_code == 200
    checker_cookie = res_checker.cookies.get("room_session")

    # 3. Manager creates a Room with ₹1,000 opening balance (100000 paise)
    res_room = await client.post(
        "/api/rooms",
        json={"name": "Alex & Sam Apartment", "opening_balance_paise": 100000},
        cookies={"room_session": manager_cookie}
    )
    assert res_room.status_code == 201, res_room.text
    room = res_room.json()
    assert room["name"] == "Alex & Sam Apartment"
    assert room["opening_balance_paise"] == 100000
    assert room["current_user_role"] == "MANAGER"
    assert len(room["categories"]) >= 5
    room_id = room["id"]

    # 4. Manager creates an invite link
    res_invite = await client.post(
        f"/api/rooms/{room_id}/invites",
        cookies={"room_session": manager_cookie}
    )
    assert res_invite.status_code == 200
    invite = res_invite.json()
    invite_code = invite["invite_code"]

    # 5. Checker inspects invite
    res_inspect = await client.get(f"/api/invites/{invite_code}")
    assert res_inspect.status_code == 200
    details = res_inspect.json()
    assert details["room_name"] == "Alex & Sam Apartment"
    assert details["is_valid"] is True

    # 6. Checker joins room
    res_join = await client.post(
        f"/api/invites/{invite_code}/join",
        cookies={"room_session": checker_cookie}
    )
    assert res_join.status_code == 200
    joined_room = res_join.json()
    assert joined_room["current_user_role"] == "CHECKER"
    assert len(joined_room["members"]) == 2

    # 7. Single-use check: invite cannot be reused
    res_reuse = await client.post(
        f"/api/invites/{invite_code}/join",
        cookies={"room_session": checker_cookie}
    )
    assert res_reuse.status_code == 400 or res_reuse.status_code == 410

    # 8. Room isolation & 2-person limit: Manager cannot create invite when full
    res_full_invite = await client.post(
        f"/api/rooms/{room_id}/invites",
        cookies={"room_session": manager_cookie}
    )
    assert res_full_invite.status_code == 400

@pytest.mark.asyncio
async def test_entries_and_balance_math(client):
    setup = await create_manager_and_checker(client)
    manager_cookie = setup["manager_cookie"]
    checker_cookie = setup["checker_cookie"]
    room_id = setup["room_id"]
    category_id = setup["category_id"]

    # A. Checker attempts to add entry -> 403 Forbidden
    res_checker_add = await client.post(
        f"/api/rooms/{room_id}/entries",
        json={
            "entry_type": "EXPENSE",
            "amount_paise": 50000,
            "description": "Unauthorized Checker Entry",
            "entry_date": str(date.today()),
            "category_id": category_id
        },
        cookies={"room_session": checker_cookie}
    )
    assert res_checker_add.status_code == 403

    # B. Manager adds Expense: ₹450.50 (45050 paise)
    res_e1 = await client.post(
        f"/api/rooms/{room_id}/entries",
        json={
            "entry_type": "EXPENSE",
            "amount_paise": 45050,
            "description": "Groceries & Vegetables",
            "entry_date": str(date.today()),
            "category_id": category_id,
            "notes": "Paid by cash"
        },
        cookies={"room_session": manager_cookie}
    )
    assert res_e1.status_code == 201
    entry_1 = res_e1.json()
    assert entry_1["amount_paise"] == 45050
    assert entry_1["status"] == "NEW"

    # C. Manager adds Income: ₹2,000.00 (200000 paise)
    res_e2 = await client.post(
        f"/api/rooms/{room_id}/entries",
        json={
            "entry_type": "INCOME",
            "amount_paise": 200000,
            "description": "Friend Contribution",
            "entry_date": str(date.today()),
            "category_id": category_id
        },
        cookies={"room_session": manager_cookie}
    )
    assert res_e2.status_code == 201

    # D. Check dynamic balance calculation
    # Opening: 100000 paise (₹1,000)
    # Income:  200000 paise (₹2,000)
    # Expense:  45050 paise (₹450.50)
    # Expected current balance: 100000 + 200000 - 45050 = 254950 paise (₹2,549.50)
    res_bal = await client.get(
        f"/api/rooms/{room_id}/balance",
        cookies={"room_session": checker_cookie}  # Checker can view balance
    )
    assert res_bal.status_code == 200
    bal = res_bal.json()
    assert bal["opening_balance_paise"] == 100000
    assert bal["total_income_paise"] == 200000
    assert bal["total_expense_paise"] == 45050
    assert bal["current_balance_paise"] == 254950

    # E. Test Editing entry: resets status to 'NEW' and creates version
    entry_1_id = entry_1["id"]
    res_edit = await client.put(
        f"/api/rooms/{room_id}/entries/{entry_1_id}",
        json={
            "amount_paise": 50000, # updated to ₹500
            "description": "Groceries (Updated)"
        },
        cookies={"room_session": manager_cookie}
    )
    assert res_edit.status_code == 200
    edited = res_edit.json()
    assert edited["amount_paise"] == 50000
    assert edited["status"] == "NEW"
    assert edited["versions_count"] == 1

    # Verify versions endpoint
    res_versions = await client.get(
        f"/api/rooms/{room_id}/entries/{entry_1_id}/versions",
        cookies={"room_session": checker_cookie}
    )
    assert res_versions.status_code == 200
    versions = res_versions.json()
    assert len(versions) == 1
    assert versions[0]["amount_paise"] == 45050 # original recorded in history!

    # Balance after edit: 100000 + 200000 - 50000 = 250000 paise (₹2,500.00)
    res_bal_after = await client.get(
        f"/api/rooms/{room_id}/balance",
        cookies={"room_session": manager_cookie}
    )
    assert res_bal_after.json()["current_balance_paise"] == 250000

    # F. Test soft deletion with reason
    res_del = await client.request(
        "DELETE",
        f"/api/rooms/{room_id}/entries/{entry_1_id}",
        json={"reason": "Duplicate entry"},
        cookies={"room_session": manager_cookie}
    )
    assert res_del.status_code == 200
    deleted = res_del.json()
    assert deleted["is_deleted"] is True
    assert deleted["deleted_reason"] == "Duplicate entry"

    # Balance after soft delete: 100000 + 200000 - 0 = 300000 paise
    res_bal_del = await client.get(
        f"/api/rooms/{room_id}/balance",
        cookies={"room_session": manager_cookie}
    )
    assert res_bal_del.json()["current_balance_paise"] == 300000
    assert res_bal_del.json()["total_expense_paise"] == 0

@pytest.mark.asyncio
async def test_image_receipt_upload_and_security(client):
    setup = await create_manager_and_checker(client)
    manager_cookie = setup["manager_cookie"]
    room_id = setup["room_id"]

    # Create dummy image in memory
    img = Image.new("RGB", (600, 800), color=(240, 240, 240))
    img_byte_arr = io.BytesIO()
    img.save(img_byte_arr, format="PNG")
    img_bytes = img_byte_arr.getvalue()

    # Upload receipt
    files = {"file": ("receipt.png", img_bytes, "image/png")}
    res_upload = await client.post(
        f"/api/rooms/{room_id}/media/upload?source=RECEIPT",
        files=files,
        cookies={"room_session": manager_cookie}
    )
    assert res_upload.status_code == 201, res_upload.text
    media = res_upload.json()
    assert media["mime_type"] == "image/webp"
    assert media["thumbnail_url"] is not None
    media_id = media["id"]

    # Verify download of image and thumbnail
    res_get_img = await client.get(
        f"/api/rooms/{room_id}/media/{media_id}",
        cookies={"room_session": manager_cookie}
    )
    assert res_get_img.status_code == 200
    assert res_get_img.headers["content-type"] == "image/webp"

    res_get_thumb = await client.get(
        f"/api/rooms/{room_id}/media/{media_id}/thumb",
        cookies={"room_session": manager_cookie}
    )
    assert res_get_thumb.status_code == 200

    # Room isolation test: An unauthorized user cannot access media
    res_other = await client.post("/api/auth/register", json={
        "email": "stranger@test.com",
        "password": "Password123!",
        "full_name": "Stranger"
    })
    stranger_cookie = res_other.cookies.get("room_session")
    res_forbidden_media = await client.get(
        f"/api/rooms/{room_id}/media/{media_id}",
        cookies={"room_session": stranger_cookie}
    )
    assert res_forbidden_media.status_code == 404
