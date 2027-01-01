"""Real-time multi-channel Chat API:
- support: Student <-> Trainers & Admin helpdesk (separate thread per student)
- private: Strict 1-on-1 Private Chat between Student <-> Trainer/Admin
- community: Student Peer Doubt Discussion (students discuss freely; trainers & admin can view/answer)
"""
from flask import Blueprint, g, jsonify, request

from auth import require_auth
from db import execute, query_all, query_one, utc_now
from realtime import hub

chat_bp = Blueprint("chat", __name__, url_prefix="/api/chat")


@chat_bp.get("/contacts")
@require_auth(["student", "trainer", "admin", "owner"])
def contacts():
    me = g.current_user
    if me["role"] == "student":
        people = query_all(
            "SELECT id, name, email, role, department FROM users "
            "WHERE role IN ('trainer','admin','owner') AND status = 'active' "
            "ORDER BY CASE role WHEN 'trainer' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END, name ASC"
        )
        support_threads = []
    else:
        people = query_all(
            "SELECT id, name, email, role, department FROM users "
            "WHERE id != ? AND role IN ('student','trainer','admin','owner') AND status = 'active' "
            "ORDER BY CASE role WHEN 'student' THEN 1 WHEN 'trainer' THEN 2 WHEN 'admin' THEN 3 ELSE 4 END, name ASC",
            (me["id"],),
        )
        support_threads = query_all(
            "SELECT u.id, u.name, u.email, u.role, "
            "MAX(m.created_at) AS last_at, "
            "COUNT(m.id) AS msg_count "
            "FROM users u "
            "LEFT JOIN chat_messages m ON m.channel = 'support' AND (m.sender_id = u.id OR m.recipient_id = u.id) "
            "WHERE u.role = 'student' AND u.status = 'active' "
            "GROUP BY u.id, u.name, u.email, u.role "
            "ORDER BY COALESCE(MAX(m.created_at), '') DESC, u.name ASC"
        )
    return jsonify({"contacts": people, "support_threads": support_threads})


@chat_bp.get("/messages")
@require_auth(["student", "trainer", "admin", "owner"])
def list_messages():
    me = g.current_user
    channel = (request.args.get("channel") or "community").strip().lower()
    peer_raw = (request.args.get("peer_id") or "").strip()
    peer_id = int(peer_raw) if peer_raw.isdigit() else None

    if channel not in ("support", "private", "community"):
        return jsonify({"error": "Invalid chat channel."}), 400

    base_select = (
        "SELECT m.id, m.channel, m.sender_id, m.recipient_id, m.body, m.created_at, "
        "u.name AS sender_name, u.role AS sender_role "
        "FROM chat_messages m JOIN users u ON u.id = m.sender_id "
    )

    if channel == "community":
        rows = query_all(
            base_select + "WHERE m.channel = 'community' ORDER BY m.id ASC LIMIT 300"
        )
    elif channel == "support":
        if me["role"] == "student":
            rows = query_all(
                base_select +
                "WHERE m.channel = 'support' AND (m.sender_id = ? OR m.recipient_id = ?) "
                "ORDER BY m.id ASC LIMIT 300",
                (me["id"], me["id"]),
            )
        else:
            if peer_id:
                rows = query_all(
                    base_select +
                    "WHERE m.channel = 'support' AND (m.sender_id = ? OR m.recipient_id = ?) "
                    "ORDER BY m.id ASC LIMIT 300",
                    (peer_id, peer_id),
                )
            else:
                rows = query_all(
                    base_select + "WHERE m.channel = 'support' ORDER BY m.id ASC LIMIT 300"
                )
    else:  # strict private 1-on-1 chat
        if not peer_id:
            return jsonify({"messages": []})
        rows = query_all(
            base_select +
            "WHERE m.channel = 'private' AND "
            "((m.sender_id = ? AND m.recipient_id = ?) OR (m.sender_id = ? AND m.recipient_id = ?)) "
            "ORDER BY m.id ASC LIMIT 300",
            (me["id"], peer_id, peer_id, me["id"]),
        )

    return jsonify({"messages": rows, "channel": channel, "peer_id": peer_id})


@chat_bp.post("/messages")
@require_auth(["student", "trainer", "admin", "owner"])
def send_message():
    me = g.current_user
    data = request.get_json(silent=True) or {}
    channel = (data.get("channel") or "community").strip().lower()
    body = (data.get("body") or "").strip()
    peer_raw = data.get("recipient_id")
    recipient_id = int(peer_raw) if str(peer_raw or "").isdigit() else None

    if channel not in ("support", "private", "community"):
        return jsonify({"error": "Invalid chat channel."}), 400
    if not body:
        return jsonify({"error": "Message cannot be empty."}), 400
    if channel == "private" and not recipient_id:
        return jsonify({"error": "Select a person to start private chat."}), 400
    if channel == "support" and me["role"] != "student" and not recipient_id:
        return jsonify({"error": "Select a student thread to reply."}), 400

    if channel == "community":
        recipient_id = None
    elif recipient_id and not query_one("SELECT id FROM users WHERE id = ?", (recipient_id,)):
        return jsonify({"error": "Recipient not found."}), 404

    now = utc_now()
    mid = execute(
        "INSERT INTO chat_messages (channel, sender_id, recipient_id, body, created_at) "
        "VALUES (?,?,?,?,?)",
        (channel, me["id"], recipient_id, body[:2000], now),
    )
    hub.publish("chat", {"id": mid, "channel": channel, "sender_id": me["id"], "recipient_id": recipient_id})
    return jsonify({
        "id": mid,
        "message": "Sent",
        "item": {
            "id": mid,
            "channel": channel,
            "sender_id": me["id"],
            "recipient_id": recipient_id,
            "body": body[:2000],
            "sender_name": me["name"],
            "sender_role": me["role"],
            "created_at": now,
        },
    }), 201


@chat_bp.delete("/messages/<int:msg_id>")
@require_auth(["student", "trainer", "admin", "owner"])
def delete_message(msg_id: int):
    me = g.current_user
    msg = query_one("SELECT * FROM chat_messages WHERE id = ?", (msg_id,))
    if not msg:
        return jsonify({"error": "Message not found."}), 404
    if msg["sender_id"] != me["id"] and me["role"] not in ("admin", "owner"):
        return jsonify({"error": "You can only delete your own messages."}), 403
    execute("DELETE FROM chat_messages WHERE id = ?", (msg_id,))
    hub.publish("chat", {"id": msg_id, "deleted": True})
    return jsonify({"message": "Message deleted."})
