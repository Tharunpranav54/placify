"""Student portal endpoints matching the exact Placify Student Flow."""
import secrets
from datetime import datetime, timezone
from pathlib import Path

from flask import Blueprint, g, jsonify, request
from werkzeug.utils import secure_filename

from auth import require_auth
from config import Config
from db import execute, query_all, query_one, recalc_enrollment_progress, scalar, utc_now
from realtime import hub

student_bp = Blueprint("student", __name__, url_prefix="/api/student")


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


def _attendance_summary(student_id: int, month: str = ""):
    if month:
        rows = query_all(
            "SELECT a.*, c.title AS course_title FROM attendance a "
            "JOIN courses c ON c.id = a.course_id "
            "WHERE a.student_id = ? AND a.session_date LIKE ? ORDER BY a.session_date DESC",
            (student_id, f"{month}%"),
        )
    else:
        rows = query_all(
            "SELECT a.*, c.title AS course_title FROM attendance a "
            "JOIN courses c ON c.id = a.course_id "
            "WHERE a.student_id = ? ORDER BY a.session_date DESC",
            (student_id,),
        )
    total = len(rows)
    present_like = sum(1 for r in rows if r["status"] in ("present", "late"))
    pct = round((present_like / total) * 100) if total else 0
    return rows, pct, total, present_like


@student_bp.get("/dashboard")
@require_auth(["student"])
def dashboard():
    sid = g.current_user["id"]
    courses = query_all(
        "SELECT c.*, e.progress_pct, e.enrolled_at, e.batch_id, b.name AS batch_name, "
        "u.name AS trainer_name, "
        "(SELECT COUNT(*) FROM course_modules m WHERE m.course_id = c.id) AS total_modules, "
        "(SELECT COUNT(*) FROM module_progress mp WHERE mp.course_id = c.id AND mp.student_id = e.student_id) AS done_modules "
        "FROM enrollments e JOIN courses c ON c.id = e.course_id "
        "LEFT JOIN batches b ON b.id = e.batch_id "
        "LEFT JOIN users u ON u.id = c.trainer_id "
        "WHERE e.student_id = ? ORDER BY e.enrolled_at DESC",
        (sid,),
    )
    _, att_pct, att_total, att_present = _attendance_summary(sid)
    assignments_count = int(scalar(
        "SELECT COUNT(*) AS c FROM assignments a "
        "JOIN enrollments e ON e.course_id = a.course_id AND e.student_id = ?",
        (sid,), 0
    ))
    submitted_count = int(scalar("SELECT COUNT(*) AS c FROM submissions WHERE student_id = ?", (sid,), 0))
    cert_count = int(scalar(
        "SELECT COUNT(*) AS c FROM certificates WHERE student_id = ? AND status = 'approved'",
        (sid,), 0
    ))
    next_class = query_one(
        "SELECT lc.*, c.title AS course_title FROM live_classes lc "
        "JOIN courses c ON c.id = lc.course_id "
        "JOIN enrollments e ON e.course_id = lc.course_id AND e.student_id = ? "
        "ORDER BY lc.is_live DESC, lc.session_date ASC LIMIT 1",
        (sid,),
    )
    notices = query_all(
        "SELECT * FROM notices WHERE audience IN ('all','students') ORDER BY id DESC LIMIT 5"
    )
    return jsonify({
        "kpis": {
            "enrolled_courses": len(courses),
            "attendance_pct": att_pct,
            "attendance_present": att_present,
            "attendance_total": att_total,
            "assignments": assignments_count,
            "submitted_assignments": submitted_count,
            "certificates": cert_count,
        },
        "courses": courses,
        "next_class": next_class,
        "notices": notices,
    })


@student_bp.get("/courses")
@require_auth(["student"])
def list_courses():
    sid = g.current_user["id"]
    enrolled = query_all(
        "SELECT c.*, e.progress_pct, e.enrolled_at, b.name AS batch_name, b.timing AS batch_timing, u.name AS trainer_name "
        "FROM enrollments e JOIN courses c ON c.id = e.course_id "
        "LEFT JOIN batches b ON b.id = e.batch_id "
        "LEFT JOIN users u ON u.id = c.trainer_id "
        "WHERE e.student_id = ? ORDER BY e.enrolled_at DESC",
        (sid,),
    )
    enrolled_ids = {r["id"] for r in enrolled}
    catalog = query_all(
        "SELECT c.*, u.name AS trainer_name, "
        "(SELECT COUNT(*) FROM course_modules m WHERE m.course_id = c.id) AS module_count "
        "FROM courses c LEFT JOIN users u ON u.id = c.trainer_id "
        "WHERE c.status = 'active' ORDER BY c.id ASC"
    )
    for c in catalog:
        c["is_enrolled"] = c["id"] in enrolled_ids
    return jsonify({"enrolled": enrolled, "catalog": catalog})


@student_bp.post("/enroll")
@require_auth(["student"])
def enroll_course():
    sid = g.current_user["id"]
    data = request.get_json(silent=True) or {}
    course_id = int(data.get("course_id") or 0)
    method = (data.get("payment_method") or "UPI").strip()
    tx_ref = (data.get("transaction_ref") or f"TX-{secrets.token_hex(4).upper()}").strip()

    course = query_one("SELECT * FROM courses WHERE id = ? AND status = 'active'", (course_id,))
    if not course:
        return jsonify({"error": "Course not found."}), 404
    if query_one("SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?", (sid, course_id)):
        return jsonify({"message": "Already enrolled in this course.", "course_id": course_id})

    batch = query_one("SELECT id FROM batches WHERE course_id = ? AND status = 'active' ORDER BY id ASC LIMIT 1", (course_id,))
    now = utc_now()
    execute(
        "INSERT INTO enrollments (student_id,course_id,batch_id,status,progress_pct,enrolled_at) VALUES (?,?,?,?,?,?)",
        (sid, course_id, batch["id"] if batch else None, "active", 0, now),
    )
    receipt_no = f"PLF-RCPT-{int(datetime.now(timezone.utc).timestamp())}-{secrets.randbelow(90)+10}"
    pay_status = "pending" if method.lower() == "cash" else "paid"
    execute(
        "INSERT INTO payments (receipt_no,student_id,course_id,amount,method,status,transaction_ref,paid_at,recorded_by) "
        "VALUES (?,?,?,?,?,?,?,?,?)",
        (receipt_no, sid, course_id, int(course["fee"]), method[:50], pay_status, tx_ref[:150], now, sid),
    )
    hub.publish("enrollments", {"course_id": course_id, "student_id": sid})
    hub.publish("payments", {"student_id": sid})
    return jsonify({
        "message": f"Successfully enrolled in {course['title']}!",
        "receipt_no": receipt_no,
        "payment_status": pay_status,
    }), 201


@student_bp.get("/courses/<int:course_id>/portal")
@require_auth(["student"])
def course_portal(course_id: int):
    sid = g.current_user["id"]
    enr = query_one(
        "SELECT e.*, b.name AS batch_name, b.timing AS batch_timing "
        "FROM enrollments e LEFT JOIN batches b ON b.id = e.batch_id "
        "WHERE e.student_id = ? AND e.course_id = ?",
        (sid, course_id),
    )
    if not enr:
        return jsonify({"error": "Enroll in this course to access the learning portal."}), 403
    course = query_one(
        "SELECT c.*, u.name AS trainer_name, u.bio AS trainer_bio FROM courses c "
        "LEFT JOIN users u ON u.id = c.trainer_id WHERE c.id = ?",
        (course_id,),
    )
    modules = query_all(
        "SELECT * FROM course_modules WHERE course_id = ? ORDER BY module_no ASC, id ASC",
        (course_id,),
    )
    done_rows = query_all(
        "SELECT module_id FROM module_progress WHERE student_id = ? AND course_id = ?",
        (sid, course_id),
    )
    done_ids = {r["module_id"] for r in done_rows}
    for m in modules:
        m["completed"] = m["id"] in done_ids

    materials = query_all(
        "SELECT m.*, u.name AS uploaded_by_name FROM materials m "
        "LEFT JOIN users u ON u.id = m.uploaded_by "
        "WHERE m.course_id = ? ORDER BY m.id DESC",
        (course_id,),
    )
    return jsonify({
        "course": course,
        "enrollment": enr,
        "modules": modules,
        "videos": [m for m in materials if m["kind"] == "video"],
        "notes": [m for m in materials if m["kind"] == "note"],
    })


@student_bp.post("/modules/<int:module_id>/toggle")
@require_auth(["student"])
def toggle_module(module_id: int):
    sid = g.current_user["id"]
    mod = query_one("SELECT * FROM course_modules WHERE id = ?", (module_id,))
    if not mod:
        return jsonify({"error": "Module not found."}), 404
    course_id = mod["course_id"]
    if not query_one("SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?", (sid, course_id)):
        return jsonify({"error": "Not enrolled in this course."}), 403

    existing = query_one(
        "SELECT id FROM module_progress WHERE student_id = ? AND module_id = ?",
        (sid, module_id),
    )
    if existing:
        execute("DELETE FROM module_progress WHERE id = ?", (existing["id"],))
        completed = False
    else:
        execute(
            "INSERT INTO module_progress (student_id,course_id,module_id,completed_at) VALUES (?,?,?,?)",
            (sid, course_id, module_id, utc_now()),
        )
        completed = True
    pct = recalc_enrollment_progress(sid, course_id)
    hub.publish("progress", {"student_id": sid, "course_id": course_id, "progress_pct": pct})
    return jsonify({"completed": completed, "progress_pct": pct})


@student_bp.get("/assignments")
@require_auth(["student"])
def assignments():
    sid = g.current_user["id"]
    rows = query_all(
        "SELECT a.*, c.title AS course_title, "
        "s.id AS submission_id, s.notes AS sub_notes, s.submission_url, s.file_name, "
        "s.marks, s.feedback, s.status AS sub_status, s.submitted_at, s.graded_at "
        "FROM assignments a "
        "JOIN courses c ON c.id = a.course_id "
        "JOIN enrollments e ON e.course_id = a.course_id AND e.student_id = ? "
        "LEFT JOIN submissions s ON s.assignment_id = a.id AND s.student_id = ? "
        "ORDER BY a.due_date ASC, a.id DESC",
        (sid, sid),
    )
    return jsonify({"assignments": rows})


@student_bp.post("/assignments/<int:assignment_id>/submit")
@require_auth(["student"])
def submit_assignment(assignment_id: int):
    sid = g.current_user["id"]
    asg = query_one("SELECT * FROM assignments WHERE id = ?", (assignment_id,))
    if not asg:
        return jsonify({"error": "Assignment not found."}), 404

    if request.content_type and "multipart/form-data" in request.content_type:
        notes = (request.form.get("notes") or "").strip()
        sub_url = (request.form.get("submission_url") or "").strip()
        try:
            file_name = _save_upload(request.files.get("file"))
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
    else:
        data = request.get_json(silent=True) or {}
        notes = (data.get("notes") or "").strip()
        sub_url = (data.get("submission_url") or "").strip()
        file_name = ""

    now = utc_now()
    existing = query_one(
        "SELECT id, file_name FROM submissions WHERE assignment_id = ? AND student_id = ?",
        (assignment_id, sid),
    )
    if existing:
        execute(
            "UPDATE submissions SET notes=?, submission_url=?, file_name=?, status='submitted', submitted_at=? "
            "WHERE id=?",
            (notes[:2000], sub_url[:500], file_name or existing["file_name"], now, existing["id"]),
        )
    else:
        execute(
            "INSERT INTO submissions (assignment_id,student_id,notes,submission_url,file_name,status,submitted_at) "
            "VALUES (?,?,?,?,?,?,?)",
            (assignment_id, sid, notes[:2000], sub_url[:500], file_name, "submitted", now),
        )
    hub.publish("submissions", {"assignment_id": assignment_id, "student_id": sid})
    return jsonify({"message": "Assignment submitted successfully!"})


@student_bp.get("/attendance")
@require_auth(["student"])
def attendance():
    sid = g.current_user["id"]
    month = (request.args.get("month") or "").strip()
    rows, pct, total, present_like = _attendance_summary(sid, month)
    months = sorted({r["session_date"][:7] for r in query_all("SELECT session_date FROM attendance WHERE student_id = ?", (sid,))}, reverse=True)
    return jsonify({
        "records": rows,
        "overall_pct": pct,
        "total": total,
        "present": present_like,
        "eligible_75": pct >= 75,
        "months": months,
    })


@student_bp.get("/classes")
@require_auth(["student"])
def live_classes():
    sid = g.current_user["id"]
    rows = query_all(
        "SELECT lc.*, c.title AS course_title, u.name AS trainer_name "
        "FROM live_classes lc "
        "JOIN courses c ON c.id = lc.course_id "
        "JOIN enrollments e ON e.course_id = lc.course_id AND e.student_id = ? "
        "LEFT JOIN users u ON u.id = lc.created_by "
        "ORDER BY lc.is_live DESC, lc.session_date ASC, lc.id DESC",
        (sid,),
    )
    return jsonify({"classes": rows})


@student_bp.get("/projects")
@require_auth(["student"])
def list_projects():
    sid = g.current_user["id"]
    rows = query_all(
        "SELECT p.*, c.title AS course_title FROM projects p "
        "LEFT JOIN courses c ON c.id = p.course_id "
        "WHERE p.student_id = ? ORDER BY p.updated_at DESC",
        (sid,),
    )
    return jsonify({"projects": rows})


@student_bp.post("/projects")
@require_auth(["student"])
def save_project():
    sid = g.current_user["id"]
    if request.content_type and "multipart/form-data" in request.content_type:
        data = request.form
        try:
            fname = _save_upload(request.files.get("image"))
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
    else:
        data = request.get_json(silent=True) or {}
        fname = ""

    pid = data.get("id")
    title = (data.get("title") or "").strip()
    description = (data.get("description") or "").strip()
    status = (data.get("status") or "In Progress").strip()
    repo_url = (data.get("repo_url") or "").strip()
    demo_url = (data.get("demo_url") or "").strip()
    course_id = int(data.get("course_id")) if str(data.get("course_id") or "").isdigit() else None

    if not title:
        return jsonify({"error": "Project title is required."}), 400

    image_url = f"/api/uploads/{fname}" if fname else (data.get("image_url") or "").strip()
    now = utc_now()
    if pid and str(pid).isdigit():
        existing = query_one("SELECT * FROM projects WHERE id = ? AND student_id = ?", (int(pid), sid))
        if not existing:
            return jsonify({"error": "Project not found."}), 404
        execute(
            "UPDATE projects SET course_id=?, title=?, description=?, status=?, repo_url=?, demo_url=?, image_url=?, updated_at=? WHERE id=?",
            (course_id, title[:220], description[:2000], status[:40], repo_url[:500], demo_url[:500], image_url or existing.get("image_url", ""), now, existing["id"]),
        )
        msg = "Project updated successfully!"
    else:
        execute(
            "INSERT INTO projects (student_id,course_id,title,description,status,repo_url,demo_url,image_url,trainer_feedback,updated_at,created_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (sid, course_id, title[:220], description[:2000], status[:40], repo_url[:500], demo_url[:500], image_url, "", now, now),
        )
        msg = "Project created successfully!"
    hub.publish("projects", {"student_id": sid})
    return jsonify({"message": msg})


@student_bp.delete("/projects/<int:project_id>")
@require_auth(["student"])
def delete_project(project_id: int):
    sid = g.current_user["id"]
    execute("DELETE FROM projects WHERE id = ? AND student_id = ?", (project_id, sid))
    hub.publish("projects", {"student_id": sid})
    return jsonify({"message": "Project deleted."})


@student_bp.get("/certificates")
@require_auth(["student"])
def certificates():
    sid = g.current_user["id"]
    _, att_pct, _, _ = _attendance_summary(sid)
    enrolled = query_all(
        "SELECT c.id AS course_id, c.title, c.duration, e.progress_pct, "
        "ct.id AS cert_id, ct.cert_code, ct.status AS cert_status, ct.approved_at, ct.requested_at, ct.remarks "
        "FROM enrollments e JOIN courses c ON c.id = e.course_id "
        "LEFT JOIN certificates ct ON ct.student_id = e.student_id AND ct.course_id = e.course_id "
        "WHERE e.student_id = ? ORDER BY e.enrolled_at DESC",
        (sid,),
    )
    for row in enrolled:
        row["attendance_pct"] = att_pct
        row["eligible"] = (row["progress_pct"] >= 100 and att_pct >= 75)
    return jsonify({"items": enrolled, "student_name": g.current_user["name"]})


@student_bp.post("/certificates/request")
@require_auth(["student"])
def request_certificate():
    sid = g.current_user["id"]
    data = request.get_json(silent=True) or {}
    course_id = int(data.get("course_id") or 0)
    enr = query_one("SELECT * FROM enrollments WHERE student_id = ? AND course_id = ?", (sid, course_id))
    if not enr:
        return jsonify({"error": "Not enrolled in this course."}), 404
    existing = query_one("SELECT * FROM certificates WHERE student_id = ? AND course_id = ?", (sid, course_id))
    if existing:
        return jsonify({"message": f"Certificate already {existing['status']}.", "certificate": existing})
    code = f"PLF-CERT-{datetime.now(timezone.utc).year}-{secrets.randbelow(8999)+1000}"
    execute(
        "INSERT INTO certificates (cert_code,student_id,course_id,status,requested_at,remarks) VALUES (?,?,?,?,?,?)",
        (code, sid, course_id, "requested", utc_now(), "Submitted for admin approval."),
    )
    hub.publish("certificates", {"student_id": sid, "course_id": course_id})
    return jsonify({"message": "Certificate request submitted for admin approval!", "cert_code": code}), 201


@student_bp.get("/payments")
@require_auth(["student"])
def payments():
    sid = g.current_user["id"]
    rows = query_all(
        "SELECT p.*, c.title AS course_title, u.name AS student_name, u.email AS student_email "
        "FROM payments p JOIN courses c ON c.id = p.course_id "
        "JOIN users u ON u.id = p.student_id "
        "WHERE p.student_id = ? ORDER BY p.id DESC",
        (sid,),
    )
    return jsonify({"payments": rows})


@student_bp.get("/jobs")
@require_auth(["student"])
def jobs():
    sid = g.current_user["id"]
    rows = query_all(
        "SELECT j.*, ja.status AS app_status, ja.applied_at "
        "FROM jobs j LEFT JOIN job_applications ja ON ja.job_id = j.id AND ja.student_id = ? "
        "WHERE j.status = 'open' ORDER BY j.id DESC",
        (sid,),
    )
    return jsonify({"jobs": rows})


@student_bp.post("/jobs/<int:job_id>/apply")
@require_auth(["student"])
def apply_job(job_id: int):
    sid = g.current_user["id"]
    job = query_one("SELECT id, title FROM jobs WHERE id = ? AND status = 'open'", (job_id,))
    if not job:
        return jsonify({"error": "Job posting is no longer open."}), 404
    if query_one("SELECT id FROM job_applications WHERE job_id = ? AND student_id = ?", (job_id, sid)):
        return jsonify({"message": "You have already applied for this job."})
    now = utc_now()
    execute(
        "INSERT INTO job_applications (job_id,student_id,status,notes,applied_at,updated_at) VALUES (?,?,?,?,?,?)",
        (job_id, sid, "Applied", "", now, now),
    )
    hub.publish("jobs", {"job_id": job_id})
    return jsonify({"message": f"Applied to {job['title']} successfully!"}), 201
