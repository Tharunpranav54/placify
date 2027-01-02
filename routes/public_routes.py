"""Public endpoints: health, live courses, enquiries, institute info & SSE real-time stream."""
import queue
import re
from pathlib import Path

from flask import Blueprint, Response, jsonify, request, send_from_directory, stream_with_context

from config import Config
from db import execute, query_all, query_one, scalar, utc_now
from realtime import hub

public_bp = Blueprint("public", __name__, url_prefix="/api")

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@public_bp.get("/health")
def health():
    total_users = int(scalar("SELECT COUNT(*) AS c FROM users", (), 0))
    return jsonify({
        "status": "ok",
        "backend": Config.DB_BACKEND,
        "realtime_clients": hub.subscriber_count,
        "event_version": hub.version,
        "users": total_users,
        "ts": utc_now(),
    })


@public_bp.get("/version")
def version():
    return jsonify({"version": hub.version})


@public_bp.get("/public/info")
def public_info():
    stats = {
        "students": int(scalar("SELECT COUNT(*) AS c FROM users WHERE role = 'student'", (), 0)),
        "courses": int(scalar("SELECT COUNT(*) AS c FROM courses WHERE status = 'active'", (), 0)),
        "trainers": int(scalar("SELECT COUNT(*) AS c FROM users WHERE role = 'trainer'", (), 0)),
        "jobs": int(scalar("SELECT COUNT(*) AS c FROM jobs WHERE status = 'open'", (), 0)),
    }
    return jsonify({
        "name": Config.INSTITUTE_NAME,
        "tagline": Config.INSTITUTE_TAGLINE,
        "email": Config.INSTITUTE_EMAIL,
        "phone": Config.INSTITUTE_PHONE,
        "address": Config.INSTITUTE_ADDRESS,
        "map_url": Config.INSTITUTE_MAP_URL,
        "instagram_url": Config.INSTAGRAM_URL,
        "whatsapp_number": Config.WHATSAPP_NUMBER,
        "google_client_id": Config.GOOGLE_CLIENT_ID,
        "razorpay_key_id": Config.RAZORPAY_KEY_ID,
        "show_demo_logins": Config.SEED_DEMO_DATA,
        "stats": stats,
    })


@public_bp.get("/public/trainers")
def public_trainers():
    rows = query_all(
        "SELECT u.id, u.name, u.department, u.bio, c.title AS course_title, c.accent_color "
        "FROM users u LEFT JOIN courses c ON c.id = u.assigned_course_id "
        "WHERE u.role = 'trainer' AND u.status = 'active' ORDER BY u.id ASC LIMIT 12"
    )
    return jsonify({"trainers": rows})


@public_bp.get("/public/verify-certificate/<path:cert_code>")
def verify_certificate(cert_code: str):
    code = cert_code.strip().upper()
    row = query_one(
        "SELECT ct.cert_code, ct.status, ct.approved_at, ct.requested_at, "
        "u.name AS student_name, c.title AS course_title, c.duration "
        "FROM certificates ct JOIN users u ON u.id = ct.student_id "
        "JOIN courses c ON c.id = ct.course_id "
        "WHERE UPPER(ct.cert_code) = ?",
        (code,),
    )
    if not row or row["status"] != "approved":
        return jsonify({"verified": False, "error": "No approved certificate found for this ID."}), 404
    return jsonify({"verified": True, "certificate": row})


@public_bp.get("/public/courses")
def public_courses():
    q = (request.args.get("q") or "").strip().lower()
    rows = query_all(
        "SELECT c.*, u.name AS trainer_name, "
        "(SELECT COUNT(*) FROM course_modules m WHERE m.course_id = c.id) AS module_count, "
        "(SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS enrolled_count "
        "FROM courses c LEFT JOIN users u ON u.id = c.trainer_id "
        "WHERE c.status = 'active' ORDER BY c.id ASC"
    )
    if q:
        rows = [
            r for r in rows
            if q in (r.get("title", "").lower() + " " + r.get("short_desc", "").lower() + " " + r.get("category", "").lower())
        ]
    return jsonify({"courses": rows})


@public_bp.get("/public/courses/<int:course_id>")
def public_course_detail(course_id: int):
    course = query_one(
        "SELECT c.*, u.name AS trainer_name FROM courses c "
        "LEFT JOIN users u ON u.id = c.trainer_id WHERE c.id = ?",
        (course_id,),
    )
    if not course:
        return jsonify({"error": "Course not found"}), 404
    modules = query_all(
        "SELECT id, module_no, title, description, duration_hours "
        "FROM course_modules WHERE course_id = ? ORDER BY module_no ASC, id ASC",
        (course_id,),
    )
    course["modules"] = modules
    return jsonify({"course": course})


@public_bp.post("/enquiries")
def create_enquiry():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    phone = (data.get("phone") or "").strip()
    course = (data.get("course") or "").strip()
    message = (data.get("message") or "").strip()

    if not name or not email or not phone or not course:
        return jsonify({"error": "Name, email, phone, and course are required."}), 400
    if not _EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400

    enq_id = execute(
        "INSERT INTO enquiries (name,email,phone,course,message,status,admin_notes,created_at) "
        "VALUES (?,?,?,?,?,?,?,?)",
        (name[:150], email[:191], phone[:40], course[:150], message[:1000], "new", "", utc_now()),
    )
    hub.publish("enquiries", {"id": enq_id})
    return jsonify({
        "id": enq_id,
        "message": "Enquiry submitted successfully! Our team will contact you soon.",
    }), 201


@public_bp.get("/stream")
def sse_stream():
    """Server-Sent Events endpoint for real-time dashboard refreshes."""
    client_q = hub.subscribe()

    def generate():
        try:
            yield hub.format_sse({"topic": "connected", "version": hub.version})
            while True:
                try:
                    event = client_q.get(timeout=20)
                    yield hub.format_sse(event)
                except queue.Empty:
                    yield ": keep-alive\n\n"
        except GeneratorExit:
            pass
        finally:
            hub.unsubscribe(client_q)

    headers = {
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
    }
    return Response(stream_with_context(generate()), mimetype="text/event-stream", headers=headers)


@public_bp.get("/uploads/<path:filename>")
def serve_upload(filename: str):
    upload_dir = Path(Config.UPLOAD_FOLDER).resolve()
    safe_name = Path(filename).name
    target = (upload_dir / safe_name).resolve()
    if not str(target).startswith(str(upload_dir)) or not target.exists():
        return jsonify({"error": "File not found"}), 404
    return send_from_directory(str(upload_dir), safe_name)
