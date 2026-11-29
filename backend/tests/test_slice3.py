import pytest
import io
from PIL import Image
from datetime import date

async def setup_chat_room(client):
    res_m = await client.post("/api/auth/register", json={
        "email": "m_chat@test.com",
        "password": "Password123!",
        "full_name": "Alex Manager"
    })
    m_cookie = res_m.cookies.get("room_session")

    res_c = await client.post("/api/auth/register", json={
        "email": "c_chat@test.com",
        "password": "Password123!",
        "full_name": "Sam Checker"
    })
    c_cookie = res_c.cookies.get("room_session")

    res_room = await client.post(
        "/api/rooms",
        json={"name": "Chat & Reports Room", "opening_balance_paise": 50000},
        cookies={"room_session": m_cookie}
    )
    room = res_room.json()
    room_id = room["id"]
    cat_id = room["categories"][0]["id"]

    res_inv = await client.post(f"/api/rooms/{room_id}/invites", cookies={"room_session": m_cookie})
    invite_code = res_inv.json()["invite_code"]

    await client.post(f"/api/invites/{invite_code}/join", cookies={"room_session": c_cookie})

    return {
        "m_cookie": m_cookie,
        "c_cookie": c_cookie,
        "room_id": room_id,
        "cat_id": cat_id
    }

@pytest.mark.asyncio
async def test_chat_with_entry_ref_and_reply(client):
    env = await setup_chat_room(client)
    m_cookie = env["m_cookie"]
    c_cookie = env["c_cookie"]
    room_id = env["room_id"]
    cat_id = env["cat_id"]

    # 1. Manager adds an expense
    res_e = await client.post(
        f"/api/rooms/{room_id}/entries",
        json={
            "entry_type": "EXPENSE",
            "amount_paise": 124000,
            "description": "Groceries from Nature's Basket",
            "entry_date": str(date.today()),
            "category_id": cat_id
        },
        cookies={"room_session": m_cookie}
    )
    entry_id = res_e.json()["id"]

    # 2. Checker sends a message referencing this entry ("Re: Groceries ₹1,240")
    res_msg1 = await client.post(
        f"/api/rooms/{room_id}/messages",
        json={
            "message_text": "Did you pick up the olive oil as well?",
            "entry_ref_id": entry_id
        },
        cookies={"room_session": c_cookie}
    )
    assert res_msg1.status_code == 201
    msg1 = res_msg1.json()
    assert msg1["message_text"] == "Did you pick up the olive oil as well?"
    assert msg1["entry_ref"] is not None
    assert msg1["entry_ref"]["amount_paise"] == 124000
    msg1_id = msg1["id"]

    # 3. Manager replies to this specific message
    res_msg2 = await client.post(
        f"/api/rooms/{room_id}/messages",
        json={
            "message_text": "Yes, it is included on line 3 of the receipt!",
            "reply_to_id": msg1_id
        },
        cookies={"room_session": m_cookie}
    )
    assert res_msg2.status_code == 201
    msg2 = res_msg2.json()
    assert msg2["reply_to"] is not None
    assert msg2["reply_to"]["sender_name"] == "Sam Checker"

    # 4. List messages
    res_list = await client.get(
        f"/api/rooms/{room_id}/messages",
        cookies={"room_session": m_cookie}
    )
    assert res_list.status_code == 200
    all_msgs = res_list.json()
    assert len(all_msgs) == 2

@pytest.mark.asyncio
async def test_reports_and_csv_export(client):
    env = await setup_chat_room(client)
    m_cookie = env["m_cookie"]
    room_id = env["room_id"]
    cat_id = env["cat_id"]

    # Add expense & income
    await client.post(
        f"/api/rooms/{room_id}/entries",
        json={
            "entry_type": "EXPENSE",
            "amount_paise": 60000,
            "description": "Electricity Bill",
            "entry_date": str(date.today()),
            "category_id": cat_id
        },
        cookies={"room_session": m_cookie}
    )
    await client.post(
        f"/api/rooms/{room_id}/entries",
        json={
            "entry_type": "INCOME",
            "amount_paise": 150000,
            "description": "Shared Deposit",
            "entry_date": str(date.today()),
            "category_id": cat_id
        },
        cookies={"room_session": m_cookie}
    )

    # 1. Monthly report
    res_m_rep = await client.get(
        f"/api/rooms/{room_id}/reports/monthly",
        cookies={"room_session": m_cookie}
    )
    assert res_m_rep.status_code == 200
    m_rep = res_m_rep.json()
    assert len(m_rep) >= 1
    assert m_rep[0]["expense_paise"] == 60000
    assert m_rep[0]["income_paise"] == 150000

    # 2. Category spending
    res_cat_rep = await client.get(
        f"/api/rooms/{room_id}/reports/categories",
        cookies={"room_session": m_cookie}
    )
    assert res_cat_rep.status_code == 200
    cats = res_cat_rep.json()
    assert len(cats) >= 1
    assert cats[0]["amount_paise"] == 60000

    # 3. CSV Export
    res_csv = await client.get(
        f"/api/rooms/{room_id}/reports/export-csv",
        cookies={"room_session": m_cookie}
    )
    assert res_csv.status_code == 200
    assert "text/csv" in res_csv.headers["content-type"]
    assert "Electricity Bill" in res_csv.text
    assert "Shared Deposit" in res_csv.text

    # 4. Activity stream
    res_act = await client.get(
        f"/api/rooms/{room_id}/activity",
        cookies={"room_session": m_cookie}
    )
    assert res_act.status_code == 200
    activities = res_act.json()
    assert len(activities) >= 2
