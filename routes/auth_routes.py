"""Authentication routes: email-first check, register + OTP verify, login, forgot/reset password, profile."""
import json
import re
from datetime import datetime, timedelta, timezone

from flask import Blueprint, g, jsonify, request

from auth import (
    check_rate_limit,
    clear_failed_attempts,
    create_token,
    generate_otp,
    hash_password,
    public_user,
    record_failed_attempt,
    require_auth,
    verify_password,
)
from config import Config
from db import execute, query_one, utc_now
from realtime import hub

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _expiry_str(minutes: int = 15) -> str:
    return (datetime.now(timezone.utc) + timedelta(minutes=minutes)).strftime("%Y-%m-%d %H:%M:%S")


@auth_bp.post("/check-email")
def check_email():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    if not _EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    user = query_one("SELECT id, role, status FROM users WHERE email = ?", (email,))
    return jsonify({
        "exists": bool(user),
        "role_hint": user["role"] if user else None,
        "status": user["status"] if user else None,
    })


@auth_bp.post("/register")
def register_student():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    phone = (data.get("phone") or "").strip()
    password = data.get("password") or ""
    course_id = data.get("course_id")
    college = (data.get("college") or "").strip()
    department = (data.get("department") or "").strip()
    degree = (data.get("degree") or "").strip()
    year_of_study = (data.get("year_of_study") or "").strip()

    if not name or not email or not password:
        return jsonify({"error": "Name, email, and password are required."}), 400
    if not _EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters."}), 400

    existing = query_one("SELECT id FROM users WHERE email = ?", (email,))
    if existing:
        return jsonify({"error": "An account with this email already exists. Please login."}), 409

    now = utc_now()
    otp_code = generate_otp()
    payload = {
        "name": name[:150],
        "email": email[:191],
        "phone": phone[:40],
        "password_hash": hash_password(password),
        "course_id": int(course_id) if str(course_id).isdigit() else None,
        "college": college[:200],
        "department": department[:150],
        "degree": degree[:80],
        "year_of_study": year_of_study[:40],
    }

    # Invalidate old unused OTPs for this email
    execute("UPDATE otp_tokens SET used = 1 WHERE email = ? AND purpose = 'register'", (email,))
    execute(
        "INSERT INTO otp_tokens (email,purpose,code,payload_json,expires_at,used,created_at) "
        "VALUES (?,?,?,?,?,?,?)",
        (email, "register", otp_code, json.dumps(payload), _expiry_str(15), 0, now),
    )

    resp = {
        "message": "Verification code sent to your email. Enter the 6-digit code to activate your account.",
        "email": email,
        "requires_otp": True,
    }
    if Config.DEV_EXPOSE_OTP:
        resp["dev_otp"] = otp_code
    return jsonify(resp), 201


@auth_bp.post("/verify-otp")
def verify_otp():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    code = (data.get("code") or "").strip()

    if not email or not code:
        return jsonify({"error": "Email and verification code are required."}), 400

    row = query_one(
        "SELECT * FROM otp_tokens WHERE email = ? AND purpose = 'register' AND used = 0 "
        "ORDER BY id DESC LIMIT 1",
        (email,),
    )
    if not row or row["code"] != code:
        return jsonify({"error": "Invalid verification code."}), 400
    if row["expires_at"] < utc_now():
        return jsonify({"error": "Verification code has expired. Please register again."}), 400

    payload = json.loads(row["payload_json"])
    if query_one("SELECT id FROM users WHERE email = ?", (email,)):
        execute("UPDATE otp_tokens SET used = 1 WHERE id = ?", (row["id"],))
        return jsonify({"error": "Account already verified. Please login."}), 409

    now = utc_now()
    user_id = execute(
        "INSERT INTO users (name,email,password_hash,role,phone,college,department,degree,year_of_study,roll_no,status,email_verified,created_at,updated_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            payload["name"], payload["email"], payload["password_hash"], "student",
            payload.get("phone", ""), payload.get("college", ""), payload.get("department", ""),
            payload.get("degree", ""), payload.get("year_of_study", ""),
            f"PLF-{datetime.now(timezone.utc).year}-{str(int(datetime.now().timestamp()))[-4:]}",
            "active", 1, now, now,
        ),
    )
    execute("UPDATE otp_tokens SET used = 1 WHERE id = ?", (row["id"],))

    # Optional initial course enrollment requested during registration
    cid = payload.get("course_id")
    if cid and query_one("SELECT id FROM courses WHERE id = ? AND status = 'active'", (cid,)):
        batch = query_one("SELECT id FROM batches WHERE course_id = ? AND status = 'active' ORDER BY id ASC LIMIT 1", (cid,))
        execute(
            "INSERT INTO enrollments (student_id,course_id,batch_id,status,progress_pct,enrolled_at) VALUES (?,?,?,?,?,?)",
            (user_id, cid, batch["id"] if batch else None, "active", 0, now),
        )

    user = query_one("SELECT * FROM users WHERE id = ?", (user_id,))
    token = create_token(user)
    hub.publish("students", {"id": user_id})
    return jsonify({"token": token, "user": public_user(user), "message": "Account verified successfully!"})


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    client_key = f"{request.remote_addr or 'local'}:{email}"
    allowed, retry_after = check_rate_limit(client_key)
    if not allowed:
        return jsonify({
            "error": f"Too many failed attempts. Please wait {retry_after} seconds and try again."
        }), 429

    user = query_one("SELECT * FROM users WHERE email = ?", (email,))
    if not user or not verify_password(password, user["password_hash"]):
        record_failed_attempt(client_key)
        return jsonify({"error": "Invalid email or password."}), 401
    if user.get("status") != "active":
        return jsonify({"error": "Your account is deactivated. Please contact admin."}), 403

    clear_failed_attempts(client_key)
    token = create_token(user)
    return jsonify({"token": token, "user": public_user(user)})


@auth_bp.post("/forgot-password")
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    if not _EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    user = query_one("SELECT id FROM users WHERE email = ?", (email,))
    resp = {"message": "If an account exists for that email, a reset code has been generated."}
    if user:
        code = generate_otp()
        execute("UPDATE otp_tokens SET used = 1 WHERE email = ? AND purpose = 'reset'", (email,))
        execute(
            "INSERT INTO otp_tokens (email,purpose,code,payload_json,expires_at,used,created_at) "
            "VALUES (?,?,?,?,?,?,?)",
            (email, "reset", code, "{}", _expiry_str(20), 0, utc_now()),
        )
        if Config.DEV_EXPOSE_OTP:
            resp["dev_otp"] = code
    return jsonify(resp)


@auth_bp.post("/reset-password")
def reset_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    code = (data.get("code") or "").strip()
    new_password = data.get("new_password") or ""

    if not email or not code or len(new_password) < 6:
        return jsonify({"error": "Valid email, code, and password (6+ chars) are required."}), 400

    row = query_one(
        "SELECT * FROM otp_tokens WHERE email = ? AND purpose = 'reset' AND used = 0 ORDER BY id DESC LIMIT 1",
        (email,),
    )
    if not row or row["code"] != code or row["expires_at"] < utc_now():
        return jsonify({"error": "Invalid or expired reset code."}), 400

    execute(
        "UPDATE users SET password_hash = ?, updated_at = ? WHERE email = ?",
        (hash_password(new_password), utc_now(), email),
    )
    execute("UPDATE otp_tokens SET used = 1 WHERE id = ?", (row["id"],))
    return jsonify({"message": "Password updated successfully. You can now login."})


@auth_bp.get("/me")
@require_auth()
def me():
    return jsonify({"user": public_user(g.current_user)})


@auth_bp.put("/profile")
@require_auth()
def update_profile():
    user = g.current_user
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or user["name"]).strip()
    phone = (data.get("phone") if data.get("phone") is not None else user.get("phone", "")).strip()
    college = (data.get("college") if data.get("college") is not None else user.get("college", "")).strip()
    department = (data.get("department") if data.get("department") is not None else user.get("department", "")).strip()
    degree = (data.get("degree") if data.get("degree") is not None else user.get("degree", "")).strip()
    year_of_study = (data.get("year_of_study") if data.get("year_of_study") is not None else user.get("year_of_study", "")).strip()
    bio = (data.get("bio") if data.get("bio") is not None else user.get("bio", "")).strip()

    execute(
        "UPDATE users SET name=?, phone=?, college=?, department=?, degree=?, year_of_study=?, bio=?, updated_at=? WHERE id=?",
        (name[:150], phone[:40], college[:200], department[:150], degree[:80], year_of_study[:40], bio[:500], utc_now(), user["id"]),
    )
    if data.get("new_password"):
        npw = data["new_password"]
        if len(npw) < 6:
            return jsonify({"error": "New password must be at least 6 characters."}), 400
        cur_pw = data.get("current_password") or ""
        if not verify_password(cur_pw, user["password_hash"]):
            return jsonify({"error": "Current password is incorrect."}), 400
        execute("UPDATE users SET password_hash=?, updated_at=? WHERE id=?", (hash_password(npw), utc_now(), user["id"]))

    updated = query_one("SELECT * FROM users WHERE id = ?", (user["id"],))
    return jsonify({"user": public_user(updated), "message": "Profile updated successfully."})
