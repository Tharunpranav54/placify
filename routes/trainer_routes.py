"""Trainer portal endpoints: videos, notes, assignments + grading, attendance, Meet classes, projects, students."""
import secrets
from pathlib import Path

from flask import Blueprint, g, jsonify, request
from werkzeug.utils import secure_filename

from auth import require_auth
from config import Config
from db import execute, query_all, query_one, scalar, utc_now
from realtime import hub

trainer_bp = Blueprint("trainer", __name__, url_prefix="/api/trainer")


def _save_upload(file_storage) -> str:
    if not file_storage or not file_storage.filename:
        return ""
    orig = secure_filename(file_storage.filename)
    ext = orig.rsplit(".", 1)[-1].lower() if "." in orig else ""
    if ext not in Config.ALLOWED_UPLOAD_EXT:
        raise ValueError(f"Unsupported file type .{ext}")
    upload_dir = Path(Config.UPLOAD_FOLDER)
    upload_dir.mkdir(parents=True, exist_ok=True)
    fname = f"{secrets.token_hex(8)}_{orig}"
    file_storage.save(str(upload_dir / fname))
    return fname


def _scoped_course_id():
    u = g.current_user
    if u.get("role") == "owner":
        return None
    cid = u.get("assigned_course_id")
    return int(cid) if cid else None


@trainer_bp.get("/overview")
@require_auth(["trainer", "admin", "owner"])
def overview():
    scid = _scoped_course_id()
    if scid:
        courses = query_all(
            "SELECT c.id, c.title, c.category, c.duration, "
            "(SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS student_count "
            "FROM courses c WHERE c.status = 'active' AND c.id = ? ORDER BY c.id ASC",
            (scid,),
        )
        batches = query_all(
            "SELECT b.*, c.title AS course_title FROM batches b "
            "JOIN courses c ON c.id = b.course_id WHERE b.course_id = ? ORDER BY b.id ASC",
            (scid,),
        )
        modules = query_all(
            "SELECT m.id, m.course_id, m.module_no, m.title FROM course_modules m WHERE m.course_id = ? ORDER BY m.module_no ASC",
            (scid,),
        )
        kpis = {
            "courses": len(courses),
            "students": int(scalar("SELECT COUNT(DISTINCT student_id) AS c FROM enrollments WHERE course_id = ?", (scid,), 0)),
            "materials": int(scalar("SELECT COUNT(*) AS c FROM materials WHERE course_id = ?", (scid,), 0)),
            "assignments": int(scalar("SELECT COUNT(*) AS c FROM assignments WHERE course_id = ?", (scid,), 0)),
            "pending_grades": int(scalar(
                "SELECT COUNT(*) AS c FROM submissions s JOIN assignments a ON a.id = s.assignment_id "
                "WHERE s.status = 'submitted' AND a.course_id = ?", (scid,), 0)),
            "live_classes": int(scalar("SELECT COUNT(*) AS c FROM live_classes WHERE course_id = ?", (scid,), 0)),
        }
    else:
        courses = query_all(
            "SELECT c.id, c.title, c.category, c.duration, "
            "(SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS student_count "
            "FROM courses c WHERE c.status = 'active' ORDER BY c.id ASC"
        )
        batches = query_all(
            "SELECT b.*, c.title AS course_title FROM batches b "
            "JOIN courses c ON c.id = b.course_id ORDER BY b.id ASC"
        )
        modules = query_all(
            "SELECT m.id, m.course_id, m.module_no, m.title FROM course_modules m ORDER BY m.course_id ASC, m.module_no ASC"
        )
        kpis = {
            "courses": len(courses),
            "students": int(scalar("SELECT COUNT(*) AS c FROM users WHERE role = 'student'", (), 0)),
            "materials": int(scalar("SELECT COUNT(*) AS c FROM materials", (), 0)),
            "assignments": int(scalar("SELECT COUNT(*) AS c FROM assignments", (), 0)),
            "pending_grades": int(scalar("SELECT COUNT(*) AS c FROM submissions WHERE status = 'submitted'", (), 0)),
            "live_classes": int(scalar("SELECT COUNT(*) AS c FROM live_classes", (), 0)),
        }
    return jsonify({"kpis": kpis, "courses": courses, "batches": batches, "modules": modules})


@trainer_bp.get("/students")
@require_auth(["trainer", "admin", "owner"])
def students():
    course_id = (request.args.get("course_id") or "").strip()
    q = (request.args.get("q") or "").strip().lower()
    page = max(1, int(request.args.get("page") or 1))
    limit = min(100, max(5, int(request.args.get("limit") or 25)))
    offset = (page - 1) * limit

    scid = _scoped_course_id()
    if scid and not course_id:
        course_id = str(scid)
    params = []
    where = "u.role = 'student'"
    join_course = ""
    if course_id.isdigit():
        join_course = "JOIN enrollments ec ON ec.student_id = u.id AND ec.course_id = ?"
        params.append(int(course_id))
    if q:
        where += " AND (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.roll_no) LIKE ?)"
        like = f"%{q}%"
        params.extend([like, like, like])

    total = int(scalar(f"SELECT COUNT(DISTINCT u.id) AS c FROM users u {join_course} WHERE {where}", params, 0))
    rows = query_all(
        f"SELECT DISTINCT u.id, u.name, u.email, u.phone, u.college, u.department, u.roll_no, u.status, "
        f"(SELECT GROUP_CONCAT(c2.title, ', ') FROM enrollments e2 JOIN courses c2 ON c2.id = e2.course_id WHERE e2.student_id = u.id) AS courses_text, "
        f"(SELECT ROUND(AVG(e3.progress_pct)) FROM enrollments e3 WHERE e3.student_id = u.id) AS avg_progress, "
        f"(SELECT ROUND(SUM(CASE WHEN a.status IN ('present','late') THEN 1.0 ELSE 0.0 END) * 100.0 / NULLIF(COUNT(*), 0)) FROM attendance a WHERE a.student_id = u.id) AS attendance_pct "
        f"FROM users u {join_course} WHERE {where} ORDER BY u.id DESC LIMIT ? OFFSET ?",
        (*params, limit, offset),
    )
    return jsonify({"students": rows, "total": total, "page": page, "limit": limit})


@trainer_bp.get("/materials")
@require_auth(["trainer", "admin", "owner"])
def list_materials():
    kind = (request.args.get("kind") or "").strip()
    course_id = (request.args.get("course_id") or "").strip()
    scid = _scoped_course_id()
    if scid:
        course_id = str(scid)
    clauses = []
    scid = _scoped_course_id()
    if scid and not course_id:
        course_id = str(scid)
    params = []
    if kind in ("video", "note"):
        clauses.append("m.kind = ?")
        params.append(kind)
    if course_id.isdigit():
        clauses.append("m.course_id = ?")
        params.append(int(course_id))
    where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
    rows = query_all(
        f"SELECT m.*, c.title AS course_title, cm.title AS module_title, u.name AS uploaded_by_name "
        f"FROM materials m JOIN courses c ON c.id = m.course_id "
        f"LEFT JOIN course_modules cm ON cm.id = m.module_id "
        f"LEFT JOIN users u ON u.id = m.uploaded_by {where} ORDER BY m.id DESC",
        params,
    )
    return jsonify({"materials": rows})


@trainer_bp.post("/materials")
@require_auth(["trainer", "admin", "owner"])
def create_material():
    uid = g.current_user["id"]
    if request.content_type and "multipart/form-data" in request.content_type:
        data = request.form
        try:
            file_name = _save_upload(request.files.get("file"))
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
    else:
        data = request.get_json(silent=True) or {}
        file_name = ""

    course_id = int(data.get("course_id") or 0)
    module_id = int(data.get("module_id")) if str(data.get("module_id") or "").isdigit() else None
    kind = (data.get("kind") or "note").strip().lower()
    title = (data.get("title") or "").strip()
    description = (data.get("description") or "").strip()
    url = (data.get("url") or "").strip()

    if file_name and not url:
        url = f"/api/uploads/{file_name}"
    if kind not in ("video", "note") or not course_id or not title or not url:
        return jsonify({"error": "Course, type, title, and URL or file are required."}), 400

    mid = execute(
        "INSERT INTO materials (course_id,module_id,kind,title,description,url,file_name,uploaded_by,created_at) "
        "VALUES (?,?,?,?,?,?,?,?,?)",
        (course_id, module_id, kind, title[:220], description[:1500], url[:500], file_name, uid, utc_now()),
    )
    hub.publish("materials", {"id": mid, "course_id": course_id, "kind": kind})
    return jsonify({"id": mid, "message": f"{kind.title()} uploaded successfully!"}), 201


@trainer_bp.put("/materials/<int:mat_id>")
@require_auth(["trainer", "admin", "owner"])
def update_material(mat_id: int):
    existing = query_one("SELECT * FROM materials WHERE id = ?", (mat_id,))
    if not existing:
        return jsonify({"error": "Material not found."}), 404
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or existing["title"]).strip()
    description = (data.get("description") if data.get("description") is not None else existing["description"]).strip()
    url = (data.get("url") or existing["url"]).strip()
    course_id = int(data.get("course_id") or existing["course_id"])
    module_id = int(data.get("module_id")) if str(data.get("module_id") or "").isdigit() else existing.get("module_id")
    execute(
        "UPDATE materials SET course_id=?, module_id=?, title=?, description=?, url=? WHERE id=?",
        (course_id, module_id, title[:220], description[:1500], url[:500], mat_id),
    )
    hub.publish("materials", {"id": mat_id, "course_id": course_id})
    return jsonify({"message": "Material updated."})


@trainer_bp.delete("/materials/<int:mat_id>")
@require_auth(["trainer", "admin", "owner"])
def delete_material(mat_id: int):
    execute("DELETE FROM materials WHERE id = ?", (mat_id,))
    hub.publish("materials", {"id": mat_id, "deleted": True})
    return jsonify({"message": "Material deleted."})


@trainer_bp.get("/assignments")
@require_auth(["trainer", "admin", "owner"])
def list_assignments():
    scid = _scoped_course_id()
    if scid:
        rows = query_all(
            "SELECT a.*, c.title AS course_title, "
            "(SELECT COUNT(*) FROM submissions s WHERE s.assignment_id = a.id) AS submission_count "
            "FROM assignments a JOIN courses c ON c.id = a.course_id WHERE a.course_id = ? ORDER BY a.id DESC",
            (scid,),
        )
    else:
        rows = query_all(
            "SELECT a.*, c.title AS course_title, "
            "(SELECT COUNT(*) FROM submissions s WHERE s.assignment_id = a.id) AS submission_count "
            "FROM assignments a JOIN courses c ON c.id = a.course_id ORDER BY a.id DESC"
        )
    return jsonify({"assignments": rows})


@trainer_bp.post("/assignments")
@require_auth(["trainer", "admin", "owner"])
def create_assignment():
    data = request.get_json(silent=True) or {}
    course_id = int(data.get("course_id") or 0)
    batch_id = int(data.get("batch_id")) if str(data.get("batch_id") or "").isdigit() else None
    title = (data.get("title") or "").strip()
    description = (data.get("description") or "").strip()
    due_date = (data.get("due_date") or "").strip()
    max_marks = int(data.get("max_marks") or 100)

    if not course_id or not title or not due_date:
        return jsonify({"error": "Course, title, and due date are required."}), 400

    aid = execute(
        "INSERT INTO assignments (course_id,batch_id,title,description,due_date,max_marks,created_by,created_at) "
        "VALUES (?,?,?,?,?,?,?,?)",
        (course_id, batch_id, title[:220], description[:2000], due_date[:40], max_marks, g.current_user["id"], utc_now()),
    )
    hub.publish("assignments", {"id": aid, "course_id": course_id})
    return jsonify({"id": aid, "message": "Assignment created and published to students!"}), 201


@trainer_bp.put("/assignments/<int:asg_id>")
@require_auth(["trainer", "admin", "owner"])
def update_assignment(asg_id: int):
    existing = query_one("SELECT * FROM assignments WHERE id = ?", (asg_id,))
    if not existing:
        return jsonify({"error": "Assignment not found."}), 404
    data = request.get_json(silent=True) or {}
    execute(
        "UPDATE assignments SET course_id=?, title=?, description=?, due_date=?, max_marks=? WHERE id=?",
        (
            int(data.get("course_id") or existing["course_id"]),
            (data.get("title") or existing["title"]).strip()[:220],
            (data.get("description") if data.get("description") is not None else existing["description"]).strip()[:2000],
            (data.get("due_date") or existing["due_date"]).strip()[:40],
            int(data.get("max_marks") or existing["max_marks"]),
            asg_id,
        ),
    )
    hub.publish("assignments", {"id": asg_id})
    return jsonify({"message": "Assignment updated."})


@trainer_bp.delete("/assignments/<int:asg_id>")
@require_auth(["trainer", "admin", "owner"])
def delete_assignment(asg_id: int):
    execute("DELETE FROM assignments WHERE id = ?", (asg_id,))
    hub.publish("assignments", {"id": asg_id, "deleted": True})
    return jsonify({"message": "Assignment deleted."})


@trainer_bp.get("/assignments/<int:asg_id>/submissions")
@require_auth(["trainer", "admin", "owner"])
def assignment_submissions(asg_id: int):
    rows = query_all(
        "SELECT s.*, u.name AS student_name, u.email AS student_email, u.roll_no "
        "FROM submissions s JOIN users u ON u.id = s.student_id "
        "WHERE s.assignment_id = ? ORDER BY s.submitted_at DESC",
        (asg_id,),
    )
    return jsonify({"submissions": rows})


@trainer_bp.put("/submissions/<int:sub_id>/grade")
@require_auth(["trainer", "admin", "owner"])
def grade_submission(sub_id: int):
    data = request.get_json(silent=True) or {}
    marks = data.get("marks")
    feedback = (data.get("feedback") or "").strip()
    if marks is None or not str(marks).isdigit():
        return jsonify({"error": "Valid numeric marks required."}), 400
    execute(
        "UPDATE submissions SET marks=?, feedback=?, status='graded', graded_at=? WHERE id=?",
        (int(marks), feedback[:1000], utc_now(), sub_id),
    )
    hub.publish("submissions", {"id": sub_id, "graded": True})
    return jsonify({"message": "Submission graded successfully!"})


@trainer_bp.get("/attendance")
@require_auth(["trainer", "admin", "owner"])
def get_attendance_sheet():
    course_id = int(request.args.get("course_id") or 0)
    session_date = (request.args.get("date") or "").strip()
    if not course_id or not session_date:
        return jsonify({"error": "Course and date are required."}), 400
    rows = query_all(
        "SELECT u.id AS student_id, u.name, u.email, u.roll_no, e.batch_id, "
        "a.status, a.remarks "
        "FROM enrollments e JOIN users u ON u.id = e.student_id "
        "LEFT JOIN attendance a ON a.student_id = u.id AND a.course_id = ? AND a.session_date = ? "
        "WHERE e.course_id = ? AND u.role = 'student' ORDER BY u.name ASC",
        (course_id, session_date, course_id),
    )
    return jsonify({"roster": rows})


@trainer_bp.post("/attendance")
@require_auth(["trainer", "admin", "owner"])
def mark_attendance_bulk():
    data = request.get_json(silent=True) or {}
    course_id = int(data.get("course_id") or 0)
    session_date = (data.get("date") or "").strip()
    entries = data.get("entries") or []
    if not course_id or not session_date or not entries:
        return jsonify({"error": "Course, date, and attendance entries are required."}), 400

    now = utc_now()
    marker_id = g.current_user["id"]
    count = 0
    for item in entries:
        sid = int(item.get("student_id") or 0)
        status = (item.get("status") or "present").strip().lower()
        remarks = (item.get("remarks") or "").strip()[:255]
        if not sid or status not in ("present", "absent", "late"):
            continue
        existing = query_one(
            "SELECT id FROM attendance WHERE student_id=? AND course_id=? AND session_date=?",
            (sid, course_id, session_date),
        )
        if existing:
            execute(
                "UPDATE attendance SET status=?, remarks=?, marked_by=?, updated_at=? WHERE id=?",
                (status, remarks, marker_id, now, existing["id"]),
            )
        else:
            batch_id = int(item["batch_id"]) if str(item.get("batch_id") or "").isdigit() else None
            execute(
                "INSERT INTO attendance (student_id,course_id,batch_id,session_date,status,remarks,marked_by,updated_at) "
                "VALUES (?,?,?,?,?,?,?,?)",
                (sid, course_id, batch_id, session_date, status, remarks, marker_id, now),
            )
        count += 1
    hub.publish("attendance", {"course_id": course_id, "date": session_date})
    return jsonify({"message": f"Saved attendance for {count} students."})


@trainer_bp.get("/classes")
@require_auth(["trainer", "admin", "owner"])
def list_classes():
    scid = _scoped_course_id()
    if scid:
        rows = query_all(
            "SELECT lc.*, c.title AS course_title, u.name AS trainer_name "
            "FROM live_classes lc JOIN courses c ON c.id = lc.course_id "
            "LEFT JOIN users u ON u.id = lc.created_by WHERE lc.course_id = ? ORDER BY lc.is_live DESC, lc.session_date DESC",
            (scid,),
        )
    else:
        rows = query_all(
            "SELECT lc.*, c.title AS course_title, u.name AS trainer_name "
            "FROM live_classes lc JOIN courses c ON c.id = lc.course_id "
            "LEFT JOIN users u ON u.id = lc.created_by ORDER BY lc.is_live DESC, lc.session_date DESC"
        )
    return jsonify({"classes": rows})


@trainer_bp.post("/classes")
@require_auth(["trainer", "admin", "owner"])
def create_class():
    data = request.get_json(silent=True) or {}
    course_id = int(data.get("course_id") or 0)
    batch_id = int(data.get("batch_id")) if str(data.get("batch_id") or "").isdigit() else None
    title = (data.get("title") or "").strip()
    meet_link = (data.get("meet_link") or "").strip()
    session_date = (data.get("session_date") or "").strip()
    session_time = (data.get("session_time") or "").strip()
    is_live = 1 if data.get("is_live") else 0

    if not course_id or not title or not meet_link or not session_date or not session_time:
        return jsonify({"error": "Course, title, Google Meet link, date, and time are required."}), 400

    cid = execute(
        "INSERT INTO live_classes (course_id,batch_id,title,meet_link,session_date,session_time,is_live,created_by,created_at) "
        "VALUES (?,?,?,?,?,?,?,?,?)",
        (course_id, batch_id, title[:220], meet_link[:500], session_date[:40], session_time[:60], is_live, g.current_user["id"], utc_now()),
    )
    hub.publish("classes", {"id": cid, "course_id": course_id})
    return jsonify({"id": cid, "message": "Google Meet class scheduled!"}), 201


@trainer_bp.put("/classes/<int:class_id>")
@require_auth(["trainer", "admin", "owner"])
def update_class(class_id: int):
    existing = query_one("SELECT * FROM live_classes WHERE id = ?", (class_id,))
    if not existing:
        return jsonify({"error": "Class not found."}), 404
    data = request.get_json(silent=True) or {}
    execute(
        "UPDATE live_classes SET course_id=?, title=?, meet_link=?, session_date=?, session_time=?, is_live=? WHERE id=?",
        (
            int(data.get("course_id") or existing["course_id"]),
            (data.get("title") or existing["title"]).strip()[:220],
            (data.get("meet_link") or existing["meet_link"]).strip()[:500],
            (data.get("session_date") or existing["session_date"]).strip()[:40],
            (data.get("session_time") or existing["session_time"]).strip()[:60],
            1 if data.get("is_live", existing["is_live"]) else 0,
            class_id,
        ),
    )
    hub.publish("classes", {"id": class_id})
    return jsonify({"message": "Class updated."})


@trainer_bp.delete("/classes/<int:class_id>")
@require_auth(["trainer", "admin", "owner"])
def delete_class(class_id: int):
    execute("DELETE FROM live_classes WHERE id = ?", (class_id,))
    hub.publish("classes", {"id": class_id, "deleted": True})
    return jsonify({"message": "Class deleted."})


@trainer_bp.get("/projects")
@require_auth(["trainer", "admin", "owner"])
def list_projects():
    rows = query_all(
        "SELECT p.*, u.name AS student_name, u.email AS student_email, c.title AS course_title "
        "FROM projects p JOIN users u ON u.id = p.student_id "
        "LEFT JOIN courses c ON c.id = p.course_id ORDER BY p.updated_at DESC"
    )
    return jsonify({"projects": rows})


@trainer_bp.put("/projects/<int:project_id>/review")
@require_auth(["trainer", "admin", "owner"])
def review_project(project_id: int):
    data = request.get_json(silent=True) or {}
    status = (data.get("status") or "Under Review").strip()
    feedback = (data.get("trainer_feedback") or "").strip()
    execute(
        "UPDATE projects SET status=?, trainer_feedback=?, updated_at=? WHERE id=?",
        (status[:40], feedback[:1500], utc_now(), project_id),
    )
    hub.publish("projects", {"id": project_id, "reviewed": True})
    return jsonify({"message": "Project review saved!"})
