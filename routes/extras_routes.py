"""Extra Placify features: MCQ Quizzes (auto-graded), Admin Fee/Attendance Reminders & Razorpay Orders."""
import base64
import json
import secrets
import urllib.request

from flask import Blueprint, g, jsonify, request

from auth import require_auth
from config import Config
from db import execute, query_all, query_one, utc_now
from realtime import hub

extras_bp = Blueprint("extras", __name__, url_prefix="/api")


# ---------- QUIZZES (MCQ + AUTO-GRADING) ----------
@extras_bp.get("/quizzes")
@require_auth(["student", "trainer", "admin", "owner"])
def list_quizzes():
    me = g.current_user
    course_id = (request.args.get("course_id") or "").strip()
    if me["role"] == "student":
        rows = query_all(
            "SELECT q.id, q.course_id, q.title, q.description, q.pass_pct, q.questions_json, q.created_at, "
            "c.title AS course_title, "
            "(SELECT MAX(a.pct) FROM quiz_attempts a WHERE a.quiz_id = q.id AND a.student_id = ?) AS best_pct, "
            "(SELECT COUNT(*) FROM quiz_attempts a WHERE a.quiz_id = q.id AND a.student_id = ?) AS attempt_count "
            "FROM quizzes q JOIN courses c ON c.id = q.course_id "
            "ORDER BY q.id DESC",
            (me["id"], me["id"]),
        )
    else:
        params = []
        where = ""
        if course_id.isdigit():
            where = "WHERE q.course_id = ?"
            params.append(int(course_id))
        rows = query_all(
            f"SELECT q.*, c.title AS course_title, "
            f"(SELECT COUNT(*) FROM quiz_attempts a WHERE a.quiz_id = q.id) AS attempt_count "
            f"FROM quizzes q JOIN courses c ON c.id = q.course_id {where} ORDER BY q.id DESC",
            params,
        )
    out = []
    for r in rows:
        try:
            qs = json.loads(r.get("questions_json") or "[]")
        except Exception:
            qs = []
        safe_qs = [{"q": x.get("q", ""), "options": x.get("options", [])} for x in qs]
        out.append({
            "id": r["id"],
            "course_id": r["course_id"],
            "course_title": r.get("course_title", ""),
            "title": r["title"],
            "description": r.get("description", ""),
            "pass_pct": r.get("pass_pct", 60),
            "question_count": len(qs),
            "questions": safe_qs if me["role"] == "student" else qs,
            "best_pct": r.get("best_pct"),
            "attempt_count": r.get("attempt_count", 0),
            "created_at": r.get("created_at", ""),
        })
    return jsonify({"quizzes": out})


@extras_bp.post("/quizzes")
@require_auth(["trainer", "admin", "owner"])
def create_quiz():
    data = request.get_json(silent=True) or {}
    course_id = int(data.get("course_id") or 0)
    title = (data.get("title") or "").strip()
    description = (data.get("description") or "").strip()
    pass_pct = int(data.get("pass_pct") or 60)
    questions = data.get("questions") or []
    if not course_id or not title or not questions:
        return jsonify({"error": "Course, title, and at least one MCQ question are required."}), 400
    qid = execute(
        "INSERT INTO quizzes (course_id,title,description,questions_json,pass_pct,created_by,created_at) "
        "VALUES (?,?,?,?,?,?,?)",
        (course_id, title[:220], description[:1000], json.dumps(questions), pass_pct, g.current_user["id"], utc_now()),
    )
    hub.publish("quizzes", {"id": qid})
    return jsonify({"id": qid, "message": "Quiz published live!"}), 201


@extras_bp.delete("/quizzes/<int:quiz_id>")
@require_auth(["trainer", "admin", "owner"])
def delete_quiz(quiz_id: int):
    execute("DELETE FROM quizzes WHERE id = ?", (quiz_id,))
    hub.publish("quizzes", {"id": quiz_id, "deleted": True})
    return jsonify({"message": "Quiz deleted."})


@extras_bp.post("/quizzes/<int:quiz_id>/attempt")
@require_auth(["student"])
def attempt_quiz(quiz_id: int):
    quiz = query_one("SELECT * FROM quizzes WHERE id = ?", (quiz_id,))
    if not quiz:
        return jsonify({"error": "Quiz not found."}), 404
    data = request.get_json(silent=True) or {}
    answers = data.get("answers") or []
    questions = json.loads(quiz.get("questions_json") or "[]")
    total = len(questions)
    score = 0
    for idx, q in enumerate(questions):
        ans = answers[idx] if idx < len(answers) else None
        if str(ans) == str(q.get("answer")):
            score += 1
    pct = round((score / total) * 100) if total else 0
    passed = 1 if pct >= int(quiz.get("pass_pct") or 60) else 0
    execute(
        "INSERT INTO quiz_attempts (quiz_id,student_id,score,total,pct,passed,attempted_at) VALUES (?,?,?,?,?,?,?)",
        (quiz_id, g.current_user["id"], score, total, pct, passed, utc_now()),
    )
    return jsonify({
        "score": score,
        "total": total,
        "pct": pct,
        "passed": bool(passed),
        "pass_pct": quiz.get("pass_pct", 60),
    })


# ---------- ADMIN REMINDERS (PENDING FEES & <75% ATTENDANCE) ----------
@extras_bp.get("/admin/reminders")
@require_auth(["admin", "owner", "trainer"])
def reminders():
    pending_fees = query_all(
        "SELECT p.id, p.receipt_no, p.amount, c.title AS course_title, "
        "u.name AS student_name, u.email, u.phone "
        "FROM payments p JOIN users u ON u.id = p.student_id "
        "JOIN courses c ON c.id = p.course_id WHERE p.status = 'pending' ORDER BY p.id DESC"
    )
    low_att = query_all(
        "SELECT u.id, u.name, u.email, u.phone, "
        "COUNT(a.id) AS total_classes, "
        "ROUND(SUM(CASE WHEN a.status IN ('present','late') THEN 1.0 ELSE 0.0 END) * 100.0 / NULLIF(COUNT(a.id),0)) AS attendance_pct "
        "FROM users u JOIN attendance a ON a.student_id = u.id "
        "WHERE u.role = 'student' GROUP BY u.id, u.name, u.email, u.phone "
        "HAVING attendance_pct < 75 ORDER BY attendance_pct ASC"
    )
    return jsonify({"pending_fees": pending_fees, "low_attendance": low_att})


# ---------- RAZORPAY ORDER CREATION ----------
@extras_bp.post("/student/payments/razorpay-order")
@require_auth(["student"])
def razorpay_order():
    data = request.get_json(silent=True) or {}
    course_id = int(data.get("course_id") or 0)
    course = query_one("SELECT * FROM courses WHERE id = ?", (course_id,))
    if not course:
        return jsonify({"error": "Course not found."}), 404
    if not (Config.RAZORPAY_KEY_ID and Config.RAZORPAY_KEY_SECRET):
        return jsonify({
            "configured": False,
            "message": "Live Razorpay activates once RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET are set in .env. Proceeding with standard enrollment mode.",
        })
    amount_paise = int(course["fee"]) * 100
    payload = json.dumps({
        "amount": amount_paise,
        "currency": "INR",
        "receipt": f"plf_{course_id}_{secrets.token_hex(4)}",
    }).encode("utf-8")
    auth_str = base64.b64encode(f"{Config.RAZORPAY_KEY_ID}:{Config.RAZORPAY_KEY_SECRET}".encode()).decode()
    req = urllib.request.Request(
        "https://api.razorpay.com/v1/orders",
        data=payload,
        headers={"Authorization": f"Basic {auth_str}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            order = json.loads(r.read().decode("utf-8"))
        return jsonify({"configured": True, "key_id": Config.RAZORPAY_KEY_ID, "order": order})
    except Exception as exc:
        return jsonify({"error": f"Razorpay order error: {exc}"}), 502
