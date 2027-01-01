"""Authentication, stateless HMAC tokens, password hashing, RBAC & rate limiting."""
import base64
import hashlib
import hmac
import json
import secrets
import threading
import time
from collections import defaultdict, deque
from functools import wraps
from typing import Any, Callable, Dict, Optional, Sequence, Tuple

from flask import g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash

from config import Config
from db import query_one

_rate_lock = threading.Lock()
_login_attempts: Dict[str, deque] = defaultdict(deque)


def hash_password(password: str) -> str:
    return generate_password_hash(password, method="pbkdf2:sha256", salt_length=16)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return check_password_hash(password_hash, password)
    except ValueError:
        return False


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_token(user: Dict[str, Any]) -> str:
    now = int(time.time())
    payload = {
        "uid": int(user["id"]),
        "role": user["role"],
        "email": user["email"],
        "iat": now,
        "exp": now + Config.TOKEN_TTL_SECONDS,
    }
    encoded_payload = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(
        Config.SECRET_KEY.encode("utf-8"),
        encoded_payload.encode("ascii"),
        hashlib.sha256,
    ).digest()
    return f"{encoded_payload}.{_b64url_encode(sig)}"


def decode_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        parts = token.split(".")
        if len(parts) != 2:
            return None
        encoded_payload, encoded_sig = parts
        expected_sig = hmac.new(
            Config.SECRET_KEY.encode("utf-8"),
            encoded_payload.encode("ascii"),
            hashlib.sha256,
        ).digest()
        actual_sig = _b64url_decode(encoded_sig)
        if not hmac.compare_digest(expected_sig, actual_sig):
            return None
        payload = json.loads(_b64url_decode(encoded_payload).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def generate_otp() -> str:
    return f"{secrets.randbelow(900000) + 100000}"


def check_rate_limit(key: str) -> Tuple[bool, int]:
    """Sliding-window login attempt limiter safe for concurrent threads."""
    now = time.time()
    window = Config.LOGIN_WINDOW_SECONDS
    with _rate_lock:
        q = _login_attempts[key]
        while q and now - q[0] > window:
            q.popleft()
        if len(q) >= Config.LOGIN_MAX_ATTEMPTS:
            retry_after = max(1, int(window - (now - q[0])))
            return False, retry_after
        return True, 0


def record_failed_attempt(key: str) -> None:
    with _rate_lock:
        _login_attempts[key].append(time.time())


def clear_failed_attempts(key: str) -> None:
    with _rate_lock:
        _login_attempts.pop(key, None)


def public_user(user: Dict[str, Any]) -> Dict[str, Any]:
    course_title = user.get("assigned_course_title", "")
    cid = user.get("assigned_course_id")
    if cid and not course_title:
        crow = query_one("SELECT title FROM courses WHERE id = ?", (cid,))
        course_title = crow["title"] if crow else ""
    return {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"],
        "role": user["role"],
        "phone": user.get("phone", ""),
        "college": user.get("college", ""),
        "department": user.get("department", ""),
        "degree": user.get("degree", ""),
        "year_of_study": user.get("year_of_study", ""),
        "roll_no": user.get("roll_no", ""),
        "bio": user.get("bio", ""),
        "status": user.get("status", "active"),
        "email_verified": bool(user.get("email_verified", 1)),
        "assigned_course_id": cid,
        "assigned_course_title": course_title,
        "created_at": user.get("created_at", ""),
    }


def _extract_bearer() -> Optional[str]:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    token_param = request.args.get("token", "").strip()
    if token_param:
        return token_param
    return None


def require_auth(roles: Optional[Sequence[str]] = None) -> Callable:
    def decorator(fn: Callable) -> Callable:
        @wraps(fn)
        def wrapper(*args, **kwargs):
            token = _extract_bearer()
            if not token:
                return jsonify({"error": "Authentication required"}), 401
            payload = decode_token(token)
            if not payload:
                return jsonify({"error": "Invalid or expired session token"}), 401
            user = query_one("SELECT * FROM users WHERE id = ?", (payload["uid"],))
            if not user or user.get("status") != "active":
                return jsonify({"error": "Account inactive or not found"}), 401
            if roles and user["role"] not in roles:
                return jsonify({"error": "Access denied for your role"}), 403
            g.current_user = user
            return fn(*args, **kwargs)
        return wrapper
    return decorator
