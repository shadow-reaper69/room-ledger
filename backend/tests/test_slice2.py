import pytest
from datetime import date

async def setup_room(client):
    res_m = await client.post("/api/auth/register", json={
        "email": "m_slice2@test.com",
        "password": "Password123!",
        "full_name": "Alex Manager"
    })
    m_cookie = res_m.cookies.get("room_session")

    res_c = await client.post("/api/auth/register", json={
        "email": "c_slice2@test.com",
        "password": "Password123!",
        "full_name": "Sam Checker"
    })
    c_cookie = res_c.cookies.get("room_session")

    res_room = await client.post(
        "/api/rooms",
        json={"name": "Shared Flat", "opening_balance_paise": 0},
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
async def test_seen_question_answer_flow(client):
    env = await setup_room(client)
    m_cookie = env["m_cookie"]
    c_cookie = env["c_cookie"]
    room_id = env["room_id"]
    cat_id = env["cat_id"]

    # 1. Manager adds entry
    res_create = await client.post(
        f"/api/rooms/{room_id}/entries",
        json={
            "entry_type": "EXPENSE",
            "amount_paise": 124000, # ₹1,240.00
            "description": "Weekly Groceries",
            "entry_date": str(date.today()),
            "category_id": cat_id
        },
        cookies={"room_session": m_cookie}
    )
    assert res_create.status_code == 201
    entry = res_create.json()
    entry_id = entry["id"]
    assert entry["status"] == "NEW"

    # 2. Checker taps "Looks good" (SEEN)
    res_seen = await client.post(
        f"/api/rooms/{room_id}/entries/{entry_id}/checks",
        json={"action": "SEEN"},
        cookies={"room_session": c_cookie}
    )
    assert res_seen.status_code == 200
    seen_entry = res_seen.json()
    assert seen_entry["status"] == "SEEN"
    assert len(seen_entry["checks"]) == 1
    assert seen_entry["checks"][0]["action"] == "SEEN"

    # 3. Manager edits the entry -> Must reset status to NEW and create a version!
    res_edit = await client.put(
        f"/api/rooms/{room_id}/entries/{entry_id}",
        json={"amount_paise": 130000, "description": "Weekly Groceries + Milk"},
        cookies={"room_session": m_cookie}
    )
    assert res_edit.status_code == 200
    edited_entry = res_edit.json()
    assert edited_entry["status"] == "NEW"  # Reset back to NEW per spec
    assert edited_entry["versions_count"] == 1
    assert edited_entry["amount_paise"] == 130000

    # 4. Checker asks a question: "Why was milk ₹60 extra?"
    res_question = await client.post(
        f"/api/rooms/{room_id}/entries/{entry_id}/checks",
        json={"action": "QUESTION", "comment": "Why was milk ₹60 extra?"},
        cookies={"room_session": c_cookie}
    )
    assert res_question.status_code == 200
    question_entry = res_question.json()
    assert question_entry["status"] == "QUESTION"
    assert any(c["action"] == "QUESTION" and "Why was milk" in c["comment"] for c in question_entry["checks"])

    # 5. Manager answers question: "Got organic almond milk"
    res_answer = await client.post(
        f"/api/rooms/{room_id}/entries/{entry_id}/checks",
        json={"action": "ANSWER", "comment": "Got organic almond milk"},
        cookies={"room_session": m_cookie}
    )
    assert res_answer.status_code == 200
    answered_entry = res_answer.json()
    assert answered_entry["status"] == "ANSWERED"
    assert any(c["action"] == "ANSWER" and "organic almond milk" in c["comment"] for c in answered_entry["checks"])

    # 6. Checker can now tap "Looks good" again on the answered entry
    res_seen_again = await client.post(
        f"/api/rooms/{room_id}/entries/{entry_id}/checks",
        json={"action": "SEEN"},
        cookies={"room_session": c_cookie}
    )
    assert res_seen_again.status_code == 200
    assert res_seen_again.json()["status"] == "SEEN"
