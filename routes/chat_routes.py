"""Real-time multi-channel Chat API with photo attachments:
- support: Student <-> Trainers & Admin helpdesk (separate thread per student)
- private: Strict 1-on-1 Private Chat between Student <-> Trainer/Admin
- community: Student Peer Doubt Discussion (students discuss freely; trainers & admin can view/answer)
"""
import secrets
from pathlib import Path

from flask import Blueprint, g, jsonify, request
from werkzeug.utils import secure_filename

from auth import require_auth
from config import Config
from db import execute, query_all, query_one, utc_now
from realtime import hub

chat_bp = Blueprint("chat", __name__, url_prefix="/api/chat")
_ALLOWED_IMG_EXT = {"png", "jpg", "jpeg", "webp", "gif"}


def _save_chat_image(file_storage) -> str:
    if not file_storage or not file_storage.filename:
        return ""
    orig = secure_filename(file_storage.filename)
    ext = orig.rsplit(".", 1)[-1].lower() if "." in orig else ""
    if ext not in _ALLOWED_IMG_EXT:
        raise ValueError("Only PNG, JPG, JPEG, WEBP, or GIF images are allowed.")
    upload_dir = Path(Config.UPLOAD_FOLDER)
    upload_dir.mkdir(parents=True, exist_ok=True)
    fname = f"chat_{secrets.token_hex(8)}_{orig}"
    file_storage.save(str(upload_dir / fname))
    return f"/api/uploads/{fname}"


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
        "SELECT m.id, m.channel, m.sender_id, m.recipient_id, m.body, "
        "COALESCE(m.image_url, '') AS image_url, m.created_at, "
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
    image_url = ""
    if request.content_type and "multipart/form-data" in request.content_type:
        channel = (request.form.get("channel") or "community").strip().lower()
        body = (request.form.get("body") or "").strip()
        peer_raw = request.form.get("recipient_id")
        try:
            image_url = _save_chat_image(request.files.get("image"))
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
    else:
        data = request.get_json(silent=True) or {}
        channel = (data.get("channel") or "community").strip().lower()
        body = (data.get("body") or "").strip()
        peer_raw = data.get("recipient_id")

    recipient_id = int(peer_raw) if str(peer_raw or "").isdigit() else None

    if channel not in ("support", "private", "community"):
        return jsonify({"error": "Invalid chat channel."}), 400
    if not body and not image_url:
        return jsonify({"error": "Please enter a message or attach a photo."}), 400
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
        "INSERT INTO chat_messages (channel, sender_id, recipient_id, body, image_url, created_at) "
        "VALUES (?,?,?,?,?,?)",
        (channel, me["id"], recipient_id, body[:2000], image_url, now),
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
            "image_url": image_url,
            "sender_name": me["name"],
            "sender_role": me["role"],
            "created_at": now,
        },
    }), 201


@chat_bp.get("/unread")
@require_auth(["student", "trainer", "admin", "owner"])
def unread_count():
    me = g.current_user
    after_raw = (request.args.get("after_id") or "0").strip()
    after_id = int(after_raw) if after_raw.isdigit() else 0
    if me["role"] == "student":
        row = query_one(
            "SELECT COUNT(*) AS c, COALESCE(MAX(id), 0) AS max_id FROM chat_messages "
            "WHERE id > ? AND sender_id != ? AND "
            "(channel = 'community' OR recipient_id = ?)",
            (after_id, me["id"], me["id"]),
        )
    else:
        row = query_one(
            "SELECT COUNT(*) AS c, COALESCE(MAX(id), 0) AS max_id FROM chat_messages "
            "WHERE id > ? AND sender_id != ? AND "
            "(channel IN ('community','support') OR recipient_id = ?)",
            (after_id, me["id"], me["id"]),
        )
    return jsonify({"unread": int(row["c"] if row else 0), "max_id": int(row["max_id"] if row else 0)})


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
