"""Admin & Owner endpoints: full CRUD for students (+CSV import), courses (+modules), trainers/HR/admins, batches, payments, certs, enquiries, notices, reports."""
import csv
import io
import re
import secrets
from datetime import datetime, timezone

from flask import Blueprint, Response, g, jsonify, request

from auth import hash_password, public_user, require_auth
from db import execute, query_all, query_one, recalc_course_all_progress, scalar, utc_now
from realtime import hub

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug or f"course-{secrets.token_hex(3)}"


@admin_bp.get("/dashboard")
@require_auth(["admin", "owner"])
def dashboard():
    total_revenue = int(scalar("SELECT COALESCE(SUM(amount),0) AS s FROM payments WHERE status = 'paid'", (), 0))
    pending_fees = int(scalar("SELECT COALESCE(SUM(amount),0) AS s FROM payments WHERE status = 'pending'", (), 0))
    kpis = {
        "students": int(scalar("SELECT COUNT(*) AS c FROM users WHERE role = 'student'", (), 0)),
        "courses": int(scalar("SELECT COUNT(*) AS c FROM courses WHERE status = 'active'", (), 0)),
        "trainers": int(scalar("SELECT COUNT(*) AS c FROM users WHERE role = 'trainer'", (), 0)),
        "enrollments": int(scalar("SELECT COUNT(*) AS c FROM enrollments", (), 0)),
        "total_revenue": total_revenue,
        "pending_fees": pending_fees,
        "new_enquiries": int(scalar("SELECT COUNT(*) AS c FROM enquiries WHERE status = 'new'", (), 0)),
        "pending_certs": int(scalar("SELECT COUNT(*) AS c FROM certificates WHERE status = 'requested'", (), 0)),
        "attendance_pct": int(round(scalar(
            "SELECT SUM(CASE WHEN status IN ('present','late') THEN 1.0 ELSE 0.0 END) * 100.0 / NULLIF(COUNT(*),0) FROM attendance",
            (), 0
        ))),
    }
    course_breakdown = query_all(
        "SELECT c.id, c.title, c.fee, "
        "(SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS enrolled, "
        "(SELECT COALESCE(SUM(p.amount),0) FROM payments p WHERE p.course_id = c.id AND p.status = 'paid') AS revenue "
        "FROM courses c ORDER BY enrolled DESC, c.id ASC"
    )
    recent_enquiries = query_all("SELECT * FROM enquiries ORDER BY id DESC LIMIT 5")
    recent_payments = query_all(
        "SELECT p.*, u.name AS student_name, c.title AS course_title "
        "FROM payments p JOIN users u ON u.id = p.student_id "
        "JOIN courses c ON c.id = p.course_id ORDER BY p.id DESC LIMIT 5"
    )
    return jsonify({
        "kpis": kpis,
        "course_breakdown": course_breakdown,
        "recent_enquiries": recent_enquiries,
        "recent_payments": recent_payments,
    })


# ---------- STUDENTS CRUD + CSV IMPORT ----------
@admin_bp.get("/students")
@require_auth(["admin", "owner"])
def list_students():
    q = (request.args.get("q") or "").strip().lower()
    page = max(1, int(request.args.get("page") or 1))
    limit = min(100, max(5, int(request.args.get("limit") or 20)))
    offset = (page - 1) * limit
    params = []
    where = "u.role = 'student'"
    if q:
        where += " AND (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.phone) LIKE ? OR LOWER(u.roll_no) LIKE ?)"
        like = f"%{q}%"
        params.extend([like, like, like, like])
    total = int(scalar(f"SELECT COUNT(*) AS c FROM users u WHERE {where}", params, 0))
    rows = query_all(
        f"SELECT u.id, u.name, u.email, u.phone, u.college, u.department, u.degree, u.year_of_study, u.roll_no, u.status, u.created_at, "
        f"(SELECT GROUP_CONCAT(c.title, ', ') FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.student_id = u.id) AS courses_text, "
        f"(SELECT COUNT(*) FROM enrollments e WHERE e.student_id = u.id) AS enrolled_count, "
        f"(SELECT ROUND(SUM(CASE WHEN a.status IN ('present','late') THEN 1.0 ELSE 0.0 END) * 100.0 / NULLIF(COUNT(*),0)) FROM attendance a WHERE a.student_id = u.id) AS attendance_pct "
        f"FROM users u WHERE {where} ORDER BY u.id DESC LIMIT ? OFFSET ?",
        (*params, limit, offset),
    )
    return jsonify({"students": rows, "total": total, "page": page, "limit": limit})


@admin_bp.post("/students")
@require_auth(["admin", "owner"])
def create_student():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or "Placify@123"
    if not name or not _EMAIL_RE.match(email):
        return jsonify({"error": "Valid name and email are required."}), 400
    if query_one("SELECT id FROM users WHERE email = ?", (email,)):
        return jsonify({"error": "Email already exists."}), 409
    now = utc_now()
    roll_no = (data.get("roll_no") or f"PLF-{datetime.now(timezone.utc).year}-{secrets.randbelow(8999)+1000}").strip()
    sid = execute(
        "INSERT INTO users (name,email,password_hash,role,phone,college,department,degree,year_of_study,roll_no,status,email_verified,created_at,updated_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            name[:150], email[:191], hash_password(password), "student",
            (data.get("phone") or "").strip()[:40],
            (data.get("college") or "").strip()[:200],
            (data.get("department") or "").strip()[:150],
            (data.get("degree") or "").strip()[:80],
            (data.get("year_of_study") or "").strip()[:40],
            roll_no[:80], "active", 1, now, now,
        ),
    )
    if str(data.get("course_id") or "").isdigit():
        cid = int(data["course_id"])
        if query_one("SELECT id FROM courses WHERE id = ?", (cid,)):
            batch = query_one("SELECT id FROM batches WHERE course_id = ? ORDER BY id ASC LIMIT 1", (cid,))
            execute(
                "INSERT INTO enrollments (student_id,course_id,batch_id,status,progress_pct,enrolled_at) VALUES (?,?,?,?,?,?)",
                (sid, cid, batch["id"] if batch else None, "active", 0, now),
            )
    hub.publish("students", {"id": sid})
    return jsonify({"id": sid, "message": "Student added successfully!"}), 201


@admin_bp.put("/students/<int:student_id>")
@require_auth(["admin", "owner"])
def update_student(student_id: int):
    existing = query_one("SELECT * FROM users WHERE id = ? AND role = 'student'", (student_id,))
    if not existing:
        return jsonify({"error": "Student not found."}), 404
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or existing["email"]).strip().lower()
    if email != existing["email"] and query_one("SELECT id FROM users WHERE email = ? AND id != ?", (email, student_id)):
        return jsonify({"error": "Another account already uses this email."}), 409
    execute(
        "UPDATE users SET name=?, email=?, phone=?, college=?, department=?, degree=?, year_of_study=?, roll_no=?, status=?, updated_at=? WHERE id=?",
        (
            (data.get("name") or existing["name"]).strip()[:150],
            email[:191],
            (data.get("phone") if data.get("phone") is not None else existing["phone"]).strip()[:40],
            (data.get("college") if data.get("college") is not None else existing["college"]).strip()[:200],
            (data.get("department") if data.get("department") is not None else existing["department"]).strip()[:150],
            (data.get("degree") if data.get("degree") is not None else existing["degree"]).strip()[:80],
            (data.get("year_of_study") if data.get("year_of_study") is not None else existing["year_of_study"]).strip()[:40],
            (data.get("roll_no") if data.get("roll_no") is not None else existing["roll_no"]).strip()[:80],
            (data.get("status") or existing["status"]).strip()[:30],
            utc_now(),
            student_id,
        ),
    )
    if data.get("password") and len(data["password"]) >= 6:
        execute("UPDATE users SET password_hash=? WHERE id=?", (hash_password(data["password"]), student_id))
    hub.publish("students", {"id": student_id})
    return jsonify({"message": "Student updated successfully!"})


@admin_bp.delete("/students/<int:student_id>")
@require_auth(["admin", "owner"])
def delete_student(student_id: int):
    execute("DELETE FROM users WHERE id = ? AND role = 'student'", (student_id,))
    hub.publish("students", {"id": student_id, "deleted": True})
    return jsonify({"message": "Student removed."})


@admin_bp.post("/students/import-csv")
@require_auth(["admin", "owner"])
def import_students_csv():
    """CSV bulk upload matching Placify_Full_Flow.pdf (name, email, phone, course, batch)."""
    raw_csv = ""
    if request.content_type and "multipart/form-data" in request.content_type and request.files.get("file"):
        raw_csv = request.files["file"].read().decode("utf-8-sig", errors="replace")
    else:
        data = request.get_json(silent=True) or {}
        raw_csv = data.get("csv_text") or ""

    if not raw_csv.strip():
        return jsonify({"error": "CSV file or text is empty."}), 400

    reader = csv.DictReader(io.StringIO(raw_csv))
    created = 0
    errors = []
    seen = set()
    courses_by_name = {r["title"].lower(): r["id"] for r in query_all("SELECT id, title FROM courses")}
    now = utc_now()

    for line_no, row in enumerate(reader, start=2):
        norm = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        name = norm.get("name", "")
        email = norm.get("email", "").lower()
        phone = norm.get("phone", "")
        course_name = norm.get("course", "")
        if not name or not _EMAIL_RE.match(email):
            errors.append(f"Row {line_no}: Invalid name or email ({email or 'blank'}).")
            continue
        if email in seen or query_one("SELECT id FROM users WHERE email = ?", (email,)):
            errors.append(f"Row {line_no}: Duplicate email skipped ({email}).")
            continue
        seen.add(email)
        temp_pw = secrets.token_urlsafe(12)  # Random unguessable password; reset link sets real password
        sid = execute(
            "INSERT INTO users (name,email,password_hash,role,phone,college,department,roll_no,status,email_verified,created_at,updated_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (name[:150], email[:191], hash_password(temp_pw), "student", phone[:40],
             norm.get("college", "")[:200], norm.get("department", "")[:150],
             f"PLF-CSV-{secrets.randbelow(8999)+1000}", "active", 1, now, now),
        )
        # Enroll if course matches
        cid = courses_by_name.get(course_name.lower())
        if not cid and course_name:
            for k, v in courses_by_name.items():
                if course_name.lower() in k:
                    cid = v
                    break
        if cid:
            execute(
                "INSERT INTO enrollments (student_id,course_id,status,progress_pct,enrolled_at) VALUES (?,?,?,?,?)",
                (sid, cid, "active", 0, now),
            )
        created += 1

    hub.publish("students", {"imported": created})
    return jsonify({
        "created": created,
        "errors": errors,
        "message": f"Imported {created} student(s)." + (f" {len(errors)} row(s) skipped." if errors else ""),
    })


def _admin_course_scope():
    u = g.current_user
    if u.get("role") == "owner":
        return None
    cid = u.get("assigned_course_id")
    return int(cid) if cid else None


# ---------- COURSES & SYLLABUS MODULES CRUD ----------
@admin_bp.get("/courses")
@require_auth(["admin", "owner"])
def list_courses():
    scid = _admin_course_scope()
    if scid:
        rows = query_all(
            "SELECT c.*, u.name AS trainer_name, "
            "(SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS enrolled_count, "
            "(SELECT COUNT(*) FROM course_modules m WHERE m.course_id = c.id) AS module_count "
            "FROM courses c LEFT JOIN users u ON u.id = c.trainer_id WHERE c.id = ? ORDER BY c.id ASC",
            (scid,),
        )
    else:
        rows = query_all(
            "SELECT c.*, u.name AS trainer_name, "
            "(SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS enrolled_count, "
            "(SELECT COUNT(*) FROM course_modules m WHERE m.course_id = c.id) AS module_count "
            "FROM courses c LEFT JOIN users u ON u.id = c.trainer_id ORDER BY c.id ASC"
        )
    for r in rows:
        r["modules"] = query_all(
            "SELECT * FROM course_modules WHERE course_id = ? ORDER BY module_no ASC, id ASC",
            (r["id"],),
        )
    return jsonify({"courses": rows})


@admin_bp.post("/courses")
@require_auth(["admin", "owner"])
def create_course():
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    if not title:
        return jsonify({"error": "Course title is required."}), 400
    base_slug = _slugify(title)
    slug = base_slug
    if query_one("SELECT id FROM courses WHERE slug = ?", (slug,)):
        slug = f"{base_slug}-{secrets.randbelow(900)+100}"
    now = utc_now()
    trainer_id = int(data["trainer_id"]) if str(data.get("trainer_id") or "").isdigit() else None
    cid = execute(
        "INSERT INTO courses (slug,title,category,short_desc,description,duration,language,level,end_date,fee,icon_label,accent_color,trainer_id,is_featured,status,created_at,updated_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            slug, title[:200],
            (data.get("category") or "PROGRAMMING").strip()[:100],
            (data.get("short_desc") or "").strip()[:500],
            (data.get("description") or "").strip()[:2000],
            (data.get("duration") or "3 Months").strip()[:80],
            (data.get("language") or "English").strip()[:80],
            (data.get("level") or "Beginner - Advanced").strip()[:80],
            (data.get("end_date") or "30 Dec 2026").strip()[:40],
            int(data.get("fee") or 0),
            (data.get("icon_label") or title[:2]).strip()[:6],
            (data.get("accent_color") or "#c91424").strip()[:20],
            trainer_id,
            1 if data.get("is_featured") else 0,
            (data.get("status") or "active").strip()[:30],
            now, now,
        ),
    )
    hub.publish("courses", {"id": cid})
    return jsonify({"id": cid, "message": "Course created and published live!"}), 201


@admin_bp.put("/courses/<int:course_id>")
@require_auth(["admin", "owner"])
def update_course(course_id: int):
    existing = query_one("SELECT * FROM courses WHERE id = ?", (course_id,))
    if not existing:
        return jsonify({"error": "Course not found."}), 404
    data = request.get_json(silent=True) or {}
    trainer_id = int(data["trainer_id"]) if str(data.get("trainer_id") or "").isdigit() else existing.get("trainer_id")
    execute(
        "UPDATE courses SET title=?, category=?, short_desc=?, description=?, duration=?, language=?, level=?, end_date=?, fee=?, icon_label=?, accent_color=?, trainer_id=?, is_featured=?, status=?, updated_at=? WHERE id=?",
        (
            (data.get("title") or existing["title"]).strip()[:200],
            (data.get("category") or existing["category"]).strip()[:100],
            (data.get("short_desc") if data.get("short_desc") is not None else existing["short_desc"]).strip()[:500],
            (data.get("description") if data.get("description") is not None else existing["description"]).strip()[:2000],
            (data.get("duration") or existing["duration"]).strip()[:80],
            (data.get("language") or existing["language"]).strip()[:80],
            (data.get("level") or existing["level"]).strip()[:80],
            (data.get("end_date") or existing["end_date"]).strip()[:40],
            int(data.get("fee") if data.get("fee") is not None and str(data.get("fee")) != "" else existing["fee"]),
            (data.get("icon_label") or existing["icon_label"]).strip()[:6],
            (data.get("accent_color") or existing["accent_color"]).strip()[:20],
            trainer_id,
            1 if data.get("is_featured", existing["is_featured"]) else 0,
            (data.get("status") or existing["status"]).strip()[:30],
            utc_now(),
            course_id,
        ),
    )
    hub.publish("courses", {"id": course_id})
    return jsonify({"message": "Course updated live!"})


@admin_bp.delete("/courses/<int:course_id>")
@require_auth(["admin", "owner"])
def delete_course(course_id: int):
    execute("DELETE FROM courses WHERE id = ?", (course_id,))
    hub.publish("courses", {"id": course_id, "deleted": True})
    return jsonify({"message": "Course deleted."})


@admin_bp.post("/courses/<int:course_id>/modules")
@require_auth(["admin", "owner", "trainer"])
def add_module(course_id: int):
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    if not title:
        return jsonify({"error": "Module title is required."}), 400
    next_no = int(scalar("SELECT COALESCE(MAX(module_no),0) + 1 FROM course_modules WHERE course_id = ?", (course_id,), 1))
    mid = execute(
        "INSERT INTO course_modules (course_id,module_no,title,description,duration_hours,created_at) VALUES (?,?,?,?,?,?)",
        (course_id, int(data.get("module_no") or next_no), title[:220], (data.get("description") or "").strip()[:1000], float(data.get("duration_hours") or 4), utc_now()),
    )
    recalc_course_all_progress(course_id)
    hub.publish("courses", {"course_id": course_id, "module_id": mid})
    return jsonify({"id": mid, "message": "Syllabus module added!"}), 201


@admin_bp.put("/modules/<int:module_id>")
@require_auth(["admin", "owner", "trainer"])
def update_module(module_id: int):
    existing = query_one("SELECT * FROM course_modules WHERE id = ?", (module_id,))
    if not existing:
        return jsonify({"error": "Module not found."}), 404
    data = request.get_json(silent=True) or {}
    execute(
        "UPDATE course_modules SET module_no=?, title=?, description=?, duration_hours=? WHERE id=?",
        (
            int(data.get("module_no") or existing["module_no"]),
            (data.get("title") or existing["title"]).strip()[:220],
            (data.get("description") if data.get("description") is not None else existing["description"]).strip()[:1000],
            float(data.get("duration_hours") or existing["duration_hours"]),
            module_id,
        ),
    )
    hub.publish("courses", {"course_id": existing["course_id"]})
    return jsonify({"message": "Module updated."})


@admin_bp.delete("/modules/<int:module_id>")
@require_auth(["admin", "owner", "trainer"])
def delete_module(module_id: int):
    existing = query_one("SELECT * FROM course_modules WHERE id = ?", (module_id,))
    if existing:
        execute("DELETE FROM course_modules WHERE id = ?", (module_id,))
        recalc_course_all_progress(existing["course_id"])
        hub.publish("courses", {"course_id": existing["course_id"]})
    return jsonify({"message": "Module deleted."})


# ---------- STAFF / TRAINERS / HR / ADMIN ACCOUNTS ----------
@admin_bp.get("/staff")
@require_auth(["admin", "owner"])
def list_staff():
    role_filter = (request.args.get("role") or "").strip().lower()
    if role_filter in ("trainer", "hr", "admin", "owner"):
        rows = query_all("SELECT * FROM users WHERE role = ? ORDER BY id DESC", (role_filter,))
    else:
        rows = query_all("SELECT * FROM users WHERE role IN ('trainer','hr','admin','owner') ORDER BY role ASC, id DESC")
    return jsonify({"staff": [public_user(r) for r in rows]})


@admin_bp.post("/staff")
@require_auth(["admin", "owner"])
def create_staff():
    actor = g.current_user
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    role = (data.get("role") or "trainer").strip().lower()
    password = data.get("password") or "Placify@123"
    if role not in ("trainer", "hr", "admin"):
        return jsonify({"error": "Role must be trainer, hr, or admin."}), 400
    if role == "admin" and actor["role"] != "owner":
        return jsonify({"error": "Only the Owner can create Admin accounts."}), 403
    if not name or not _EMAIL_RE.match(email):
        return jsonify({"error": "Valid name and email are required."}), 400
    if query_one("SELECT id FROM users WHERE email = ?", (email,)):
        return jsonify({"error": "Email already exists."}), 409
    assigned_course_id = int(data["assigned_course_id"]) if str(data.get("assigned_course_id") or "").isdigit() else None
    now = utc_now()
    uid = execute(
        "INSERT INTO users (name,email,password_hash,role,phone,department,bio,status,email_verified,assigned_course_id,created_at,updated_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        (name[:150], email[:191], hash_password(password), role, (data.get("phone") or "").strip()[:40],
         (data.get("department") or "").strip()[:150], (data.get("bio") or "").strip()[:500], "active", 1, assigned_course_id, now, now),
    )
    hub.publish("staff", {"id": uid, "role": role})
    return jsonify({"id": uid, "message": f"{role.title()} account created!"}), 201


@admin_bp.put("/staff/<int:user_id>")
@require_auth(["admin", "owner"])
def update_staff(user_id: int):
    existing = query_one("SELECT * FROM users WHERE id = ?", (user_id,))
    if not existing or existing["role"] == "student":
        return jsonify({"error": "Staff account not found."}), 404
    if existing["role"] in ("admin", "owner") and g.current_user["role"] != "owner" and existing["id"] != g.current_user["id"]:
        return jsonify({"error": "Only Owner can modify admin accounts."}), 403
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or existing["email"]).strip().lower()
    if email != existing["email"] and query_one("SELECT id FROM users WHERE email = ? AND id != ?", (email, user_id)):
        return jsonify({"error": "Another account already uses this email."}), 409
    assigned_cid = existing.get("assigned_course_id")
    if "assigned_course_id" in data:
        assigned_cid = int(data["assigned_course_id"]) if str(data.get("assigned_course_id") or "").isdigit() else None
    execute(
        "UPDATE users SET name=?, email=?, phone=?, department=?, bio=?, status=?, assigned_course_id=?, updated_at=? WHERE id=?",
        (
            (data.get("name") or existing["name"]).strip()[:150],
            email[:191],
            (data.get("phone") if data.get("phone") is not None else existing["phone"]).strip()[:40],
            (data.get("department") if data.get("department") is not None else existing["department"]).strip()[:150],
            (data.get("bio") if data.get("bio") is not None else existing["bio"]).strip()[:500],
            (data.get("status") or existing["status"]).strip()[:30],
            assigned_cid,
            utc_now(),
            user_id,
        ),
    )
    if data.get("password") and len(data["password"]) >= 6:
        execute("UPDATE users SET password_hash=? WHERE id=?", (hash_password(data["password"]), user_id))
    hub.publish("staff", {"id": user_id})
    return jsonify({"message": "Staff account updated."})


@admin_bp.delete("/staff/<int:user_id>")
@require_auth(["admin", "owner"])
def delete_staff(user_id: int):
    existing = query_one("SELECT * FROM users WHERE id = ?", (user_id,))
    if not existing or existing["role"] == "owner":
        return jsonify({"error": "Cannot delete owner account."}), 403
    if existing["role"] == "admin" and g.current_user["role"] != "owner":
        return jsonify({"error": "Only Owner can delete Admin accounts."}), 403
    execute("DELETE FROM users WHERE id = ?", (user_id,))
    hub.publish("staff", {"id": user_id, "deleted": True})
    return jsonify({"message": "Account removed."})


# ---------- BATCHES CRUD ----------
@admin_bp.get("/batches")
@require_auth(["admin", "owner"])
def list_batches():
    rows = query_all(
        "SELECT b.*, c.title AS course_title, u.name AS trainer_name, "
        "(SELECT COUNT(*) FROM enrollments e WHERE e.batch_id = b.id) AS student_count "
        "FROM batches b JOIN courses c ON c.id = b.course_id "
        "LEFT JOIN users u ON u.id = b.trainer_id ORDER BY b.id DESC"
    )
    return jsonify({"batches": rows})


@admin_bp.post("/batches")
@require_auth(["admin", "owner"])
def create_batch():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    course_id = int(data.get("course_id") or 0)
    if not name or not course_id:
        return jsonify({"error": "Batch name and course are required."}), 400
    trainer_id = int(data["trainer_id"]) if str(data.get("trainer_id") or "").isdigit() else None
    bid = execute(
        "INSERT INTO batches (name,course_id,trainer_id,timing,start_date,end_date,capacity,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        (name[:150], course_id, trainer_id, (data.get("timing") or "7:00 PM - 8:00 PM").strip()[:120],
         (data.get("start_date") or "").strip()[:40], (data.get("end_date") or "").strip()[:40],
         int(data.get("capacity") or 100), (data.get("status") or "active").strip()[:30], utc_now()),
    )
    hub.publish("batches", {"id": bid})
    return jsonify({"id": bid, "message": "Batch created!"}), 201


@admin_bp.delete("/batches/<int:batch_id>")
@require_auth(["admin", "owner"])
def delete_batch(batch_id: int):
    execute("DELETE FROM batches WHERE id = ?", (batch_id,))
    hub.publish("batches", {"id": batch_id, "deleted": True})
    return jsonify({"message": "Batch deleted."})


# ---------- PAYMENTS CRUD ----------
@admin_bp.get("/payments")
@require_auth(["admin", "owner"])
def list_payments():
    status = (request.args.get("status") or "").strip().lower()
    where = "WHERE p.status = ?" if status in ("paid", "pending", "refunded") else ""
    params = (status,) if where else ()
    rows = query_all(
        f"SELECT p.*, u.name AS student_name, u.email AS student_email, c.title AS course_title "
        f"FROM payments p JOIN users u ON u.id = p.student_id "
        f"JOIN courses c ON c.id = p.course_id {where} ORDER BY p.id DESC LIMIT 200",
        params,
    )
    totals = {
        "paid": int(scalar("SELECT COALESCE(SUM(amount),0) FROM payments WHERE status = 'paid'", (), 0)),
        "pending": int(scalar("SELECT COALESCE(SUM(amount),0) FROM payments WHERE status = 'pending'", (), 0)),
        "refunded": int(scalar("SELECT COALESCE(SUM(amount),0) FROM payments WHERE status = 'refunded'", (), 0)),
    }
    return jsonify({"payments": rows, "totals": totals})


@admin_bp.post("/payments")
@require_auth(["admin", "owner"])
def create_payment():
    data = request.get_json(silent=True) or {}
    student_id = int(data.get("student_id") or 0)
    course_id = int(data.get("course_id") or 0)
    amount = int(data.get("amount") or 0)
    if not student_id or not course_id or amount <= 0:
        return jsonify({"error": "Student, course, and positive amount are required."}), 400
    receipt_no = f"PLF-RCPT-{int(datetime.now(timezone.utc).timestamp())}-{secrets.randbelow(90)+10}"
    now = utc_now()
    pid = execute(
        "INSERT INTO payments (receipt_no,student_id,course_id,amount,method,status,transaction_ref,paid_at,recorded_by) VALUES (?,?,?,?,?,?,?,?,?)",
        (receipt_no, student_id, course_id, amount, (data.get("method") or "Cash").strip()[:50],
         (data.get("status") or "paid").strip()[:30], (data.get("transaction_ref") or "ADMIN-ENTRY").strip()[:150],
         now, g.current_user["id"]),
    )
    # Auto-enroll student if not yet enrolled
    if not query_one("SELECT id FROM enrollments WHERE student_id=? AND course_id=?", (student_id, course_id)):
        execute(
            "INSERT INTO enrollments (student_id,course_id,status,progress_pct,enrolled_at) VALUES (?,?,?,?,?)",
            (student_id, course_id, "active", 0, now),
        )
    hub.publish("payments", {"id": pid})
    return jsonify({"id": pid, "receipt_no": receipt_no, "message": "Payment recorded!"}), 201


@admin_bp.put("/payments/<int:pay_id>")
@require_auth(["admin", "owner"])
def update_payment(pay_id: int):
    data = request.get_json(silent=True) or {}
    status = (data.get("status") or "paid").strip().lower()
    if status not in ("paid", "pending", "refunded"):
        return jsonify({"error": "Invalid payment status."}), 400
    execute("UPDATE payments SET status=? WHERE id=?", (status, pay_id))
    hub.publish("payments", {"id": pay_id})
    return jsonify({"message": f"Payment marked as {status}."})


@admin_bp.delete("/payments/<int:pay_id>")
@require_auth(["admin", "owner"])
def delete_payment(pay_id: int):
    execute("DELETE FROM payments WHERE id = ?", (pay_id,))
    hub.publish("payments", {"id": pay_id, "deleted": True})
    return jsonify({"message": "Payment deleted."})


# ---------- CERTIFICATES ----------
@admin_bp.get("/certificates")
@require_auth(["admin", "owner"])
def list_certificates():
    rows = query_all(
        "SELECT ct.*, u.name AS student_name, u.email AS student_email, c.title AS course_title, "
        "COALESCE(e.progress_pct, 0) AS progress_pct, "
        "(SELECT ROUND(SUM(CASE WHEN a.status IN ('present','late') THEN 1.0 ELSE 0.0 END) * 100.0 / NULLIF(COUNT(*),0)) FROM attendance a WHERE a.student_id = ct.student_id) AS attendance_pct "
        "FROM certificates ct JOIN users u ON u.id = ct.student_id "
        "JOIN courses c ON c.id = ct.course_id "
        "LEFT JOIN enrollments e ON e.student_id = ct.student_id AND e.course_id = ct.course_id "
        "ORDER BY ct.id DESC"
    )
    return jsonify({"certificates": rows})


@admin_bp.put("/certificates/<int:cert_id>")
@require_auth(["admin", "owner"])
def update_certificate(cert_id: int):
    data = request.get_json(silent=True) or {}
    status = (data.get("status") or "approved").strip().lower()
    if status not in ("approved", "rejected", "requested"):
        return jsonify({"error": "Invalid status."}), 400
    remarks = (data.get("remarks") or "").strip()[:255]
    approved_at = utc_now() if status == "approved" else None
    execute(
        "UPDATE certificates SET status=?, remarks=?, approved_at=?, approved_by=? WHERE id=?",
        (status, remarks, approved_at, g.current_user["id"], cert_id),
    )
    hub.publish("certificates", {"id": cert_id, "status": status})
    return jsonify({"message": f"Certificate {status}."})


# ---------- ENQUIRIES ----------
@admin_bp.get("/enquiries")
@require_auth(["admin", "owner"])
def list_enquiries():
    rows = query_all("SELECT * FROM enquiries ORDER BY id DESC LIMIT 300")
    return jsonify({"enquiries": rows})


@admin_bp.put("/enquiries/<int:enq_id>")
@require_auth(["admin", "owner"])
def update_enquiry(enq_id: int):
    data = request.get_json(silent=True) or {}
    execute(
        "UPDATE enquiries SET status=?, admin_notes=? WHERE id=?",
        ((data.get("status") or "contacted").strip()[:30], (data.get("admin_notes") or "").strip()[:1000], enq_id),
    )
    hub.publish("enquiries", {"id": enq_id})
    return jsonify({"message": "Enquiry updated."})


@admin_bp.delete("/enquiries/<int:enq_id>")
@require_auth(["admin", "owner"])
def delete_enquiry(enq_id: int):
    execute("DELETE FROM enquiries WHERE id = ?", (enq_id,))
    hub.publish("enquiries", {"id": enq_id, "deleted": True})
    return jsonify({"message": "Enquiry deleted."})


# ---------- NOTICES ----------
@admin_bp.get("/notices")
@require_auth(["admin", "owner", "trainer", "hr"])
def list_notices():
    rows = query_all(
        "SELECT n.*, u.name AS created_by_name FROM notices n "
        "LEFT JOIN users u ON u.id = n.created_by ORDER BY n.id DESC"
    )
    return jsonify({"notices": rows})


@admin_bp.post("/notices")
@require_auth(["admin", "owner", "hr"])
def create_notice():
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    body = (data.get("body") or "").strip()
    if not title or not body:
        return jsonify({"error": "Title and message are required."}), 400
    nid = execute(
        "INSERT INTO notices (title,body,audience,priority,created_by,created_at) VALUES (?,?,?,?,?,?)",
        (title[:220], body[:2000], (data.get("audience") or "all").strip()[:40],
         (data.get("priority") or "normal").strip()[:30], g.current_user["id"], utc_now()),
    )
    hub.publish("notices", {"id": nid})
    return jsonify({"id": nid, "message": "Notice broadcast live!"}), 201


@admin_bp.delete("/notices/<int:notice_id>")
@require_auth(["admin", "owner", "hr"])
def delete_notice(notice_id: int):
    execute("DELETE FROM notices WHERE id = ?", (notice_id,))
    hub.publish("notices", {"id": notice_id, "deleted": True})
    return jsonify({"message": "Notice deleted."})


# ---------- REPORTS CSV EXPORT ----------
@admin_bp.get("/reports/export")
@require_auth(["admin", "owner", "hr"])
def export_report():
    kind = (request.args.get("type") or "students").strip().lower()
    output = io.StringIO()
    writer = csv.writer(output)
    if kind == "payments":
        writer.writerow(["Receipt No", "Student", "Email", "Course", "Amount", "Method", "Status", "Ref", "Date"])
        rows = query_all(
            "SELECT p.receipt_no, u.name, u.email, c.title, p.amount, p.method, p.status, p.transaction_ref, p.paid_at "
            "FROM payments p JOIN users u ON u.id = p.student_id JOIN courses c ON c.id = p.course_id ORDER BY p.id DESC"
        )
        for r in rows:
            writer.writerow([r["receipt_no"], r["name"], r["email"], r["title"], r["amount"], r["method"], r["status"], r["transaction_ref"], r["paid_at"]])
    elif kind == "enquiries":
        writer.writerow(["ID", "Name", "Email", "Phone", "Course", "Status", "Created At"])
        for r in query_all("SELECT id, name, email, phone, course, status, created_at FROM enquiries ORDER BY id DESC"):
            writer.writerow([r["id"], r["name"], r["email"], r["phone"], r["course"], r["status"], r["created_at"]])
    else:
        writer.writerow(["Roll No", "Name", "Email", "Phone", "College", "Department", "Courses", "Avg Progress %", "Attendance %"])
        rows = query_all(
            "SELECT u.roll_no, u.name, u.email, u.phone, u.college, u.department, "
            "(SELECT GROUP_CONCAT(c.title, ' | ') FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.student_id = u.id) AS courses, "
            "(SELECT COALESCE(ROUND(AVG(e.progress_pct)),0) FROM enrollments e WHERE e.student_id = u.id) AS prog, "
            "(SELECT COALESCE(ROUND(SUM(CASE WHEN a.status IN ('present','late') THEN 1.0 ELSE 0.0 END) * 100.0 / NULLIF(COUNT(*),0)),0) FROM attendance a WHERE a.student_id = u.id) AS att "
            "FROM users u WHERE u.role = 'student' ORDER BY u.id DESC"
        )
        for r in rows:
            writer.writerow([r["roll_no"], r["name"], r["email"], r["phone"], r["college"], r["department"], r["courses"] or "", r["prog"], r["att"]])

    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": f'attachment; filename="placify-{kind}-report.csv"'},
    )
