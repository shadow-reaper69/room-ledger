import pytest
from datetime import date

async def setup_timeline_env(client):
    res_m = await client.post("/api/auth/register", json={
        "email": "m_timeline@test.com",
        "password": "Password123!",
        "full_name": "Alex Manager"
    })
    m_cookie = res_m.cookies.get("room_session")

    res_c = await client.post("/api/auth/register", json={
        "email": "c_timeline@test.com",
        "password": "Password123!",
        "full_name": "Sam Checker"
    })
    c_cookie = res_c.cookies.get("room_session")

    res_room = await client.post(
        "/api/rooms",
        json={"name": "Timeline Shared Flat", "opening_balance_paise": 100000},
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
async def test_timeline_stream_and_idempotency(client):
    env = await setup_timeline_env(client)
    m_cookie = env["m_cookie"]
    c_cookie = env["c_cookie"]
    room_id = env["room_id"]
    cat_id = env["cat_id"]

    # 1. Send chat message with idempotency key
    res_m1 = await client.post(
        f"/api/rooms/{room_id}/timeline/messages",
        json={
            "message_text": "Hey Sam! Testing the unified stream.",
            "idempotency_key": "idem-key-001"
        },
        cookies={"room_session": m_cookie}
    )
    assert res_m1.status_code == 201
    item1 = res_m1.json()
    assert item1["kind"] == "MESSAGE"
    assert item1["body"] == "Hey Sam! Testing the unified stream."

    # 2. Duplicate send with same idempotency key -> Returns same item, no duplicate
    res_m1_dup = await client.post(
        f"/api/rooms/{room_id}/timeline/messages",
        json={
            "message_text": "Hey Sam! Testing the unified stream.",
            "idempotency_key": "idem-key-001"
        },
        cookies={"room_session": m_cookie}
    )
    assert res_m1_dup.status_code == 201 or res_m1_dup.status_code == 200
    assert res_m1_dup.json()["id"] == item1["id"]

    # 3. Manager creates Entry -> Creates ENTRY timeline item in same transaction
    res_e = await client.post(
        f"/api/rooms/{room_id}/entries",
        json={
            "entry_type": "EXPENSE",
            "amount_paise": 250000, # ₹2,500.00
            "description": "Internet & Router Setup",
            "entry_date": str(date.today()),
            "category_id": cat_id
        },
        cookies={"room_session": m_cookie}
    )
    assert res_e.status_code == 201
    entry_id = res_e.json()["id"]

    # 4. Fetch timeline feed (includes initial "{name} joined" SYSTEM line)
    res_feed = await client.get(
        f"/api/rooms/{room_id}/timeline",
        cookies={"room_session": c_cookie}
    )
    assert res_feed.status_code == 200
    feed = res_feed.json()
    items = feed["items"]
    assert len(items) == 3
    assert items[0]["kind"] == "SYSTEM"
    assert items[0]["body"] == "Sam Checker joined"
    assert items[1]["kind"] == "MESSAGE"
    assert items[2]["kind"] == "ENTRY"
    assert items[2]["ref_entry"]["amount_paise"] == 250000

    # 5. Checker asks question -> Creates SYSTEM timeline item
    res_q = await client.post(
        f"/api/rooms/{room_id}/entries/{entry_id}/checks",
        json={"action": "QUESTION", "comment": "Is this a one-time setup fee?"},
        cookies={"room_session": c_cookie}
    )
    assert res_q.status_code == 200

    # 6. Fetch timeline feed again -> Contains SYSTEM line
    res_feed_after_q = await client.get(
        f"/api/rooms/{room_id}/timeline",
        cookies={"room_session": m_cookie}
    )
    items_after_q = res_feed_after_q.json()["items"]
    assert len(items_after_q) == 4
    assert items_after_q[3]["kind"] == "SYSTEM"
    assert "asked a question" in items_after_q[3]["body"]

    # Verify incremental single-item fetch and after_item_id polling
    last_id = items_after_q[1]["id"]  # MESSAGE item
    res_single = await client.get(
        f"/api/rooms/{room_id}/timeline/items/{last_id}",
        cookies={"room_session": m_cookie}
    )
    assert res_single.status_code == 200
    assert res_single.json()["id"] == last_id

    res_newer = await client.get(
        f"/api/rooms/{room_id}/timeline?after_item_id={last_id}",
        cookies={"room_session": m_cookie}
    )
    assert res_newer.status_code == 200
    newer_items = res_newer.json()["items"]
    assert len(newer_items) == 2
    assert [it["id"] for it in newer_items] == [items_after_q[2]["id"], items_after_q[3]["id"]]

    # 7. Test Seen endpoint
    res_seen = await client.post(
        f"/api/rooms/{room_id}/timeline/seen",
        cookies={"room_session": c_cookie}
    )
    assert res_seen.status_code == 200

    # Verify message sent by Manager has seen_at populated
    res_feed_seen = await client.get(
        f"/api/rooms/{room_id}/timeline",
        cookies={"room_session": m_cookie}
    )
    first_msg = res_feed_seen.json()["items"][1]
    assert first_msg["seen_at"] is not None

@pytest.mark.asyncio
async def test_timeline_keyset_pagination_and_filters(client):
    env = await setup_timeline_env(client)
    m_cookie = env["m_cookie"]
    room_id = env["room_id"]

    # Create 5 messages
    for i in range(5):
        await client.post(
            f"/api/rooms/{room_id}/timeline/messages",
            json={"message_text": f"Msg {i+1}", "idempotency_key": f"key-{i+1}"},
            cookies={"room_session": m_cookie}
        )

    # Fetch page with limit 3
    res_page1 = await client.get(
        f"/api/rooms/{room_id}/timeline?limit=3",
        cookies={"room_session": m_cookie}
    )
    assert res_page1.status_code == 200
    p1 = res_page1.json()
    assert len(p1["items"]) == 3
    assert p1["has_more"] is True
    assert p1["next_cursor_created_at"] is not None
    assert p1["next_cursor_id"] is not None

    # Fetch older page using cursor (2 remaining messages + 1 joined SYSTEM item = 3)
    cursor_time = p1["next_cursor_created_at"]
    cursor_id = p1["next_cursor_id"]
    res_page2 = await client.get(
        f"/api/rooms/{room_id}/timeline?limit=3&before_created_at={cursor_time}&before_id={cursor_id}",
        cookies={"room_session": m_cookie}
    )
    assert res_page2.status_code == 200
    p2 = res_page2.json()
    assert len(p2["items"]) == 3
    assert p2["has_more"] is False
