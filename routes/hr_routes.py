"""HR Panel endpoints: monitoring, performance charts, jobs CRUD, student applications & reports."""
from flask import Blueprint, g, jsonify, request

from auth import require_auth
from db import execute, query_all, query_one, scalar, utc_now
from realtime import hub

hr_bp = Blueprint("hr", __name__, url_prefix="/api/hr")


@hr_bp.get("/dashboard")
@require_auth(["hr", "admin", "owner"])
def dashboard():
    total_students = int(scalar("SELECT COUNT(*) AS c FROM users WHERE role = 'student'", (), 0))
    active_courses = int(scalar("SELECT COUNT(*) AS c FROM courses WHERE status = 'active'", (), 0))
    attendance_pct = int(round(scalar(
        "SELECT SUM(CASE WHEN status IN ('present','late') THEN 1.0 ELSE 0.0 END) * 100.0 / NULLIF(COUNT(*),0) FROM attendance",
        (), 0
    )))
    open_jobs = int(scalar("SELECT COUNT(*) AS c FROM jobs WHERE status = 'open'", (), 0))
    shortlisted = int(scalar("SELECT COUNT(*) AS c FROM job_applications WHERE status IN ('Shortlisted','Interview','Selected')", (), 0))
    placement_ready = int(scalar(
        "SELECT COUNT(DISTINCT e.student_id) FROM enrollments e WHERE e.progress_pct >= 60",
        (), 0
    ))

    performance_by_course = query_all(
        "SELECT c.id, c.title, "
        "COUNT(DISTINCT e.student_id) AS students, "
        "COALESCE(ROUND(AVG(e.progress_pct)), 0) AS avg_progress, "
        "COALESCE((SELECT ROUND(SUM(CASE WHEN a.status IN ('present','late') THEN 1.0 ELSE 0.0 END) * 100.0 / NULLIF(COUNT(*),0)) FROM attendance a WHERE a.course_id = c.id), 0) AS avg_attendance "
        "FROM courses c LEFT JOIN enrollments e ON e.course_id = c.id "
        "WHERE c.status = 'active' GROUP BY c.id, c.title ORDER BY c.id ASC"
    )
    top_students = query_all(
        "SELECT u.id, u.name, u.department, u.college, "
        "COALESCE((SELECT ROUND(AVG(e.progress_pct)) FROM enrollments e WHERE e.student_id = u.id), 0) AS avg_progress, "
        "COALESCE((SELECT ROUND(SUM(CASE WHEN a.status IN ('present','late') THEN 1.0 ELSE 0.0 END) * 100.0 / NULLIF(COUNT(*),0)) FROM attendance a WHERE a.student_id = u.id), 0) AS attendance_pct, "
        "COALESCE((SELECT ROUND(AVG(s.marks)) FROM submissions s WHERE s.student_id = u.id AND s.marks IS NOT NULL), 0) AS avg_marks "
        "FROM users u WHERE u.role = 'student' ORDER BY avg_progress DESC, attendance_pct DESC LIMIT 8"
    )
    return jsonify({
        "kpis": {
            "total_students": total_students,
            "active_courses": active_courses,
            "attendance_pct": attendance_pct,
            "open_jobs": open_jobs,
            "shortlisted": shortlisted,
            "placement_ready": placement_ready,
        },
        "performance_by_course": performance_by_course,
        "top_students": top_students,
    })


@hr_bp.get("/students")
@require_auth(["hr", "admin", "owner"])
def monitor_students():
    q = (request.args.get("q") or "").strip().lower()
    course_id = (request.args.get("course_id") or "").strip()
    params = []
    where = "u.role = 'student'"
    join_c = ""
    if course_id.isdigit():
        join_c = "JOIN enrollments ec ON ec.student_id = u.id AND ec.course_id = ?"
        params.append(int(course_id))
    if q:
        where += " AND (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.college) LIKE ?)"
        like = f"%{q}%"
        params.extend([like, like, like])

    rows = query_all(
        f"SELECT DISTINCT u.id, u.name, u.email, u.phone, u.college, u.department, u.degree, u.year_of_study, u.roll_no, "
        f"(SELECT GROUP_CONCAT(c.title, ', ') FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.student_id = u.id) AS courses_text, "
        f"COALESCE((SELECT ROUND(AVG(e.progress_pct)) FROM enrollments e WHERE e.student_id = u.id), 0) AS avg_progress, "
        f"COALESCE((SELECT ROUND(SUM(CASE WHEN a.status IN ('present','late') THEN 1.0 ELSE 0.0 END) * 100.0 / NULLIF(COUNT(*),0)) FROM attendance a WHERE a.student_id = u.id), 0) AS attendance_pct, "
        f"COALESCE((SELECT ROUND(AVG(s.marks)) FROM submissions s WHERE s.student_id = u.id AND s.marks IS NOT NULL), 0) AS avg_marks, "
        f"(SELECT p.status FROM projects p WHERE p.student_id = u.id ORDER BY p.updated_at DESC LIMIT 1) AS project_status "
        f"FROM users u {join_c} WHERE {where} ORDER BY avg_progress DESC, attendance_pct DESC",
        params,
    )
    for r in rows:
        r["placement_ready"] = (r["avg_progress"] >= 60 and r["attendance_pct"] >= 75)
    return jsonify({"students": rows})


@hr_bp.get("/jobs")
@require_auth(["hr", "admin", "owner"])
def list_jobs():
    rows = query_all(
        "SELECT j.*, "
        "(SELECT COUNT(*) FROM job_applications ja WHERE ja.job_id = j.id) AS applicant_count "
        "FROM jobs j ORDER BY j.id DESC"
    )
    return jsonify({"jobs": rows})


@hr_bp.post("/jobs")
@require_auth(["hr", "admin", "owner"])
def create_job():
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    company = (data.get("company") or "").strip()
    if not title or not company:
        return jsonify({"error": "Job title and company name are required."}), 400
    jid = execute(
        "INSERT INTO jobs (title,company,location,job_type,package_lpa,skills,description,deadline,status,created_by,created_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        (
            title[:200], company[:200],
            (data.get("location") or "Chennai / Hybrid").strip()[:150],
            (data.get("job_type") or "Full Time").strip()[:60],
            (data.get("package_lpa") or "4 - 6 LPA").strip()[:60],
            (data.get("skills") or "").strip()[:500],
            (data.get("description") or "").strip()[:2000],
            (data.get("deadline") or "").strip()[:40],
            (data.get("status") or "open").strip()[:30],
            g.current_user["id"], utc_now(),
        ),
    )
    hub.publish("jobs", {"id": jid})
    return jsonify({"id": jid, "message": "Job posting published!"}), 201


@hr_bp.put("/jobs/<int:job_id>")
@require_auth(["hr", "admin", "owner"])
def update_job(job_id: int):
    existing = query_one("SELECT * FROM jobs WHERE id = ?", (job_id,))
    if not existing:
        return jsonify({"error": "Job not found."}), 404
    data = request.get_json(silent=True) or {}
    execute(
        "UPDATE jobs SET title=?, company=?, location=?, job_type=?, package_lpa=?, skills=?, description=?, deadline=?, status=? WHERE id=?",
        (
            (data.get("title") or existing["title"]).strip()[:200],
            (data.get("company") or existing["company"]).strip()[:200],
            (data.get("location") or existing["location"]).strip()[:150],
            (data.get("job_type") or existing["job_type"]).strip()[:60],
            (data.get("package_lpa") or existing["package_lpa"]).strip()[:60],
            (data.get("skills") if data.get("skills") is not None else existing["skills"]).strip()[:500],
            (data.get("description") if data.get("description") is not None else existing["description"]).strip()[:2000],
            (data.get("deadline") if data.get("deadline") is not None else existing["deadline"]).strip()[:40],
            (data.get("status") or existing["status"]).strip()[:30],
            job_id,
        ),
    )
    hub.publish("jobs", {"id": job_id})
    return jsonify({"message": "Job posting updated."})


@hr_bp.delete("/jobs/<int:job_id>")
@require_auth(["hr", "admin", "owner"])
def delete_job(job_id: int):
    execute("DELETE FROM jobs WHERE id = ?", (job_id,))
    hub.publish("jobs", {"id": job_id, "deleted": True})
    return jsonify({"message": "Job posting deleted."})


@hr_bp.get("/jobs/<int:job_id>/applications")
@require_auth(["hr", "admin", "owner"])
def job_applications(job_id: int):
    rows = query_all(
        "SELECT ja.*, u.name AS student_name, u.email AS student_email, u.phone, u.college, u.department, "
        "COALESCE((SELECT ROUND(AVG(e.progress_pct)) FROM enrollments e WHERE e.student_id = u.id), 0) AS avg_progress, "
        "COALESCE((SELECT ROUND(SUM(CASE WHEN a.status IN ('present','late') THEN 1.0 ELSE 0.0 END) * 100.0 / NULLIF(COUNT(*),0)) FROM attendance a WHERE a.student_id = u.id), 0) AS attendance_pct "
        "FROM job_applications ja JOIN users u ON u.id = ja.student_id "
        "WHERE ja.job_id = ? ORDER BY ja.applied_at DESC",
        (job_id,),
    )
    return jsonify({"applications": rows})


@hr_bp.put("/applications/<int:app_id>")
@require_auth(["hr", "admin", "owner"])
def update_application(app_id: int):
    data = request.get_json(silent=True) or {}
    status = (data.get("status") or "Shortlisted").strip()
    notes = (data.get("notes") or "").strip()
    execute(
        "UPDATE job_applications SET status=?, notes=?, updated_at=? WHERE id=?",
        (status[:40], notes[:1000], utc_now(), app_id),
    )
    hub.publish("jobs", {"app_id": app_id})
    return jsonify({"message": f"Application updated to {status}."})
