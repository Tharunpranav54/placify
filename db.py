"""High-concurrency database layer supporting SQLite (WAL mode) and MySQL (Connection Pool)."""
import sqlite3
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

from config import Config

_mysql_pool = None
_pool_lock = threading.Lock()
_sqlite_local = threading.local()
_sqlite_write_lock = threading.RLock()
_init_lock = threading.Lock()
_initialized = False


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def is_mysql() -> bool:
    return Config.DB_BACKEND == "mysql"


def _adapt_sql(sql: str) -> str:
    """Convert SQLite '?' placeholders to MySQL '%s' placeholders when running on MySQL."""
    if not is_mysql():
        return sql
    return sql.replace("?", "%s")


def _get_mysql_pool():
    global _mysql_pool
    if _mysql_pool is None:
        with _pool_lock:
            if _mysql_pool is None:
                from mysql.connector import pooling
                _mysql_pool = pooling.MySQLConnectionPool(
                    pool_name="placify_pool",
                    pool_size=min(max(Config.MYSQL_POOL_SIZE, 5), 32),
                    pool_reset_session=True,
                    host=Config.MYSQL_HOST,
                    port=Config.MYSQL_PORT,
                    user=Config.MYSQL_USER,
                    password=Config.MYSQL_PASSWORD,
                    database=Config.MYSQL_DATABASE,
                    autocommit=False,
                    charset="utf8mb4",
                    collation="utf8mb4_unicode_ci",
                )
    return _mysql_pool


def _get_sqlite_conn() -> sqlite3.Connection:
    conn = getattr(_sqlite_local, "conn", None)
    if conn is None:
        Path(Config.SQLITE_PATH).parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(Config.SQLITE_PATH, timeout=30.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        conn.execute("PRAGMA busy_timeout=30000;")
        conn.execute("PRAGMA foreign_keys=ON;")
        conn.execute("PRAGMA temp_store=MEMORY;")
        conn.execute("PRAGMA cache_size=-32000;")  # ~32MB page cache per worker conn
        _sqlite_local.conn = conn
    return conn


def get_connection():
    if is_mysql():
        return _get_mysql_pool().get_connection()
    return _get_sqlite_conn()


def close_request_conn(_exc=None) -> None:
    """Close MySQL pooled connection at end of request; keep thread-local SQLite WAL conn warm."""
    if not is_mysql():
        return
    # Handled per-call for pooled MySQL connections below


def _row_to_dict(row, cursor) -> Dict[str, Any]:
    if row is None:
        return {}
    if isinstance(row, dict):
        return dict(row)
    if isinstance(row, sqlite3.Row):
        return {k: row[k] for k in row.keys()}
    cols = [d[0] for d in cursor.description]
    return dict(zip(cols, row))


def query_all(sql: str, params: Sequence[Any] = ()) -> List[Dict[str, Any]]:
    adapted = _adapt_sql(sql)
    if is_mysql():
        conn = _get_mysql_pool().get_connection()
        try:
            cur = conn.cursor(dictionary=True)
            try:
                cur.execute(adapted, params)
                return list(cur.fetchall())
            finally:
                cur.close()
        finally:
            conn.close()
    conn = _get_sqlite_conn()
    cur = conn.execute(adapted, params)
    rows = cur.fetchall()
    return [_row_to_dict(r, cur) for r in rows]


def query_one(sql: str, params: Sequence[Any] = ()) -> Optional[Dict[str, Any]]:
    adapted = _adapt_sql(sql)
    if is_mysql():
        conn = _get_mysql_pool().get_connection()
        try:
            cur = conn.cursor(dictionary=True)
            try:
                cur.execute(adapted, params)
                row = cur.fetchone()
                return dict(row) if row is not None else None
            finally:
                cur.close()
        finally:
            conn.close()
    conn = _get_sqlite_conn()
    cur = conn.execute(adapted, params)
    row = cur.fetchone()
    return _row_to_dict(row, cur) if row is not None else None


def execute(sql: str, params: Sequence[Any] = ()) -> int:
    """Execute INSERT/UPDATE/DELETE and return lastrowid (for INSERT) or rowcount."""
    adapted = _adapt_sql(sql)
    if is_mysql():
        conn = _get_mysql_pool().get_connection()
        try:
            cur = conn.cursor()
            try:
                cur.execute(adapted, params)
                conn.commit()
                return cur.lastrowid if cur.lastrowid else cur.rowcount
            except Exception:
                conn.rollback()
                raise
            finally:
                cur.close()
        finally:
            conn.close()
    conn = _get_sqlite_conn()
    is_insert = adapted.lstrip().upper().startswith("INSERT")
    with _sqlite_write_lock:
        for attempt in range(5):
            try:
                cur = conn.execute(adapted, params)
                conn.commit()
                return cur.lastrowid if is_insert else cur.rowcount
            except sqlite3.OperationalError as exc:
                conn.rollback()
                if ("locked" in str(exc).lower() or "busy" in str(exc).lower()) and attempt < 4:
                    time.sleep(0.05 * (attempt + 1))
                    continue
                raise
            except Exception:
                conn.rollback()
                raise


def execute_many(sql: str, param_list: Sequence[Tuple[Any, ...]]) -> int:
    if not param_list:
        return 0
    adapted = _adapt_sql(sql)
    if is_mysql():
        conn = _get_mysql_pool().get_connection()
        try:
            cur = conn.cursor()
            try:
                cur.executemany(adapted, param_list)
                conn.commit()
                return cur.rowcount
            except Exception:
                conn.rollback()
                raise
            finally:
                cur.close()
        finally:
            conn.close()
    conn = _get_sqlite_conn()
    with _sqlite_write_lock:
        for attempt in range(5):
            try:
                cur = conn.executemany(adapted, param_list)
                conn.commit()
                return cur.rowcount
            except sqlite3.OperationalError as exc:
                conn.rollback()
                if ("locked" in str(exc).lower() or "busy" in str(exc).lower()) and attempt < 4:
                    time.sleep(0.05 * (attempt + 1))
                    continue
                raise
            except Exception:
                conn.rollback()
                raise


def scalar(sql: str, params: Sequence[Any] = (), default: Any = 0) -> Any:
    row = query_one(sql, params)
    if not row:
        return default
    val = next(iter(row.values()))
    return default if val is None else val


SQLITE_SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('student','trainer','admin','hr','owner')),
    phone TEXT DEFAULT '',
    college TEXT DEFAULT '',
    department TEXT DEFAULT '',
    degree TEXT DEFAULT '',
    year_of_study TEXT DEFAULT '',
    roll_no TEXT DEFAULT '',
    bio TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    email_verified INTEGER NOT NULL DEFAULT 1,
    assigned_course_id INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otp_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    purpose TEXT NOT NULL,
    code TEXT NOT NULL,
    payload_json TEXT DEFAULT '',
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Programming',
    short_desc TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    duration TEXT NOT NULL DEFAULT '3 Months',
    language TEXT NOT NULL DEFAULT 'English',
    level TEXT NOT NULL DEFAULT 'Beginner - Advanced',
    end_date TEXT DEFAULT '30 Dec 2026',
    fee INTEGER NOT NULL DEFAULT 0,
    icon_label TEXT DEFAULT 'JS',
    accent_color TEXT DEFAULT '#c91424',
    trainer_id INTEGER,
    is_featured INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (trainer_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS course_modules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL,
    module_no INTEGER NOT NULL DEFAULT 1,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    duration_hours REAL DEFAULT 4,
    created_at TEXT NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    course_id INTEGER NOT NULL,
    trainer_id INTEGER,
    timing TEXT DEFAULT '7:00 PM - 8:00 PM',
    start_date TEXT DEFAULT '',
    end_date TEXT DEFAULT '',
    capacity INTEGER NOT NULL DEFAULT 100,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (trainer_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS enrollments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    course_id INTEGER NOT NULL,
    batch_id INTEGER,
    status TEXT NOT NULL DEFAULT 'active',
    progress_pct INTEGER NOT NULL DEFAULT 0,
    enrolled_at TEXT NOT NULL,
    UNIQUE(student_id, course_id),
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS module_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    course_id INTEGER NOT NULL,
    module_id INTEGER NOT NULL,
    completed_at TEXT NOT NULL,
    UNIQUE(student_id, module_id),
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (module_id) REFERENCES course_modules(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL,
    module_id INTEGER,
    kind TEXT NOT NULL CHECK(kind IN ('video','note')),
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    url TEXT NOT NULL,
    file_name TEXT DEFAULT '',
    uploaded_by INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (module_id) REFERENCES course_modules(id) ON DELETE SET NULL,
    FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL,
    batch_id INTEGER,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    due_date TEXT NOT NULL,
    max_marks INTEGER NOT NULL DEFAULT 100,
    created_by INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assignment_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    notes TEXT DEFAULT '',
    submission_url TEXT DEFAULT '',
    file_name TEXT DEFAULT '',
    marks INTEGER,
    feedback TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'submitted',
    submitted_at TEXT NOT NULL,
    graded_at TEXT,
    UNIQUE(assignment_id, student_id),
    FOREIGN KEY (assignment_id) REFERENCES assignments(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    course_id INTEGER NOT NULL,
    batch_id INTEGER,
    session_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('present','absent','late')),
    remarks TEXT DEFAULT '',
    marked_by INTEGER,
    updated_at TEXT NOT NULL,
    UNIQUE(student_id, course_id, session_date),
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS live_classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL,
    batch_id INTEGER,
    title TEXT NOT NULL,
    meet_link TEXT NOT NULL,
    session_date TEXT NOT NULL,
    session_time TEXT NOT NULL,
    is_live INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    course_id INTEGER,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'In Progress',
    repo_url TEXT DEFAULT '',
    demo_url TEXT DEFAULT '',
    image_url TEXT DEFAULT '',
    trainer_feedback TEXT DEFAULT '',
    updated_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_no TEXT NOT NULL UNIQUE,
    student_id INTEGER NOT NULL,
    course_id INTEGER NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    method TEXT NOT NULL DEFAULT 'UPI',
    status TEXT NOT NULL DEFAULT 'paid',
    transaction_ref TEXT DEFAULT '',
    paid_at TEXT NOT NULL,
    recorded_by INTEGER,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS certificates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cert_code TEXT NOT NULL UNIQUE,
    student_id INTEGER NOT NULL,
    course_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'requested',
    requested_at TEXT NOT NULL,
    approved_at TEXT,
    approved_by INTEGER,
    remarks TEXT DEFAULT '',
    UNIQUE(student_id, course_id),
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS notices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    audience TEXT NOT NULL DEFAULT 'all',
    priority TEXT NOT NULL DEFAULT 'normal',
    created_by INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    company TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT 'Chennai / Hybrid',
    job_type TEXT NOT NULL DEFAULT 'Full Time',
    package_lpa TEXT DEFAULT '4 - 6 LPA',
    skills TEXT DEFAULT '',
    description TEXT DEFAULT '',
    deadline TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    created_by INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS job_applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Applied',
    notes TEXT DEFAULT '',
    applied_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(job_id, student_id),
    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    course TEXT NOT NULL,
    message TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'new',
    admin_notes TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel TEXT NOT NULL CHECK(channel IN ('support','private','community')),
    sender_id INTEGER NOT NULL,
    recipient_id INTEGER,
    body TEXT NOT NULL,
    image_url TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS quizzes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    questions_json TEXT NOT NULL,
    pass_pct INTEGER NOT NULL DEFAULT 60,
    created_by INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    score INTEGER NOT NULL,
    total INTEGER NOT NULL,
    pct INTEGER NOT NULL,
    passed INTEGER NOT NULL DEFAULT 0,
    attempted_at TEXT NOT NULL,
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Indexes for fast 1000+ concurrent user queries
CREATE INDEX IF NOT EXISTS idx_quizzes_course ON quizzes(course_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_student ON quiz_attempts(student_id);
CREATE INDEX IF NOT EXISTS idx_chat_channel ON chat_messages(channel, id);
CREATE INDEX IF NOT EXISTS idx_chat_private ON chat_messages(channel, sender_id, recipient_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_course ON enrollments(course_id);
CREATE INDEX IF NOT EXISTS idx_modules_course ON course_modules(course_id, module_no);
CREATE INDEX IF NOT EXISTS idx_materials_course_kind ON materials(course_id, kind);
CREATE INDEX IF NOT EXISTS idx_assignments_course ON assignments(course_id);
CREATE INDEX IF NOT EXISTS idx_submissions_assignment ON submissions(assignment_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student ON submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON attendance(student_id, session_date);
CREATE INDEX IF NOT EXISTS idx_attendance_course_date ON attendance(course_id, session_date);
CREATE INDEX IF NOT EXISTS idx_live_classes_course_date ON live_classes(course_id, session_date);
CREATE INDEX IF NOT EXISTS idx_projects_student ON projects(student_id);
CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
CREATE INDEX IF NOT EXISTS idx_certificates_status ON certificates(status);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON enquiries(status);
CREATE INDEX IF NOT EXISTS idx_otp_email_purpose ON otp_tokens(email, purpose);
"""


def init_db() -> None:
    """Initialize schema & indexes once at startup."""
    global _initialized
    with _init_lock:
        if _initialized:
            return
        if is_mysql():
            # Apply schema_mysql.sql safely when running on MySQL
            schema_file = Path(__file__).resolve().parent / "schema_mysql.sql"
            if schema_file.exists():
                conn = _get_mysql_pool().get_connection()
                try:
                    cur = conn.cursor()
                    sql_text = schema_file.read_text(encoding="utf-8")
                    for stmt in sql_text.split(";"):
                        cleaned = stmt.strip()
                        if cleaned and not cleaned.startswith("--"):
                            cur.execute(cleaned)
                    conn.commit()
                    cur.close()
                finally:
                    conn.close()
        else:
            conn = _get_sqlite_conn()
            conn.executescript(SQLITE_SCHEMA)
            # Safe idempotent migrations for existing databases
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(chat_messages)").fetchall()}
            if "image_url" not in cols:
                conn.execute("ALTER TABLE chat_messages ADD COLUMN image_url TEXT DEFAULT ''")
            ucols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
            if "assigned_course_id" not in ucols:
                conn.execute("ALTER TABLE users ADD COLUMN assigned_course_id INTEGER")
            conn.commit()
        _initialized = True


def recalc_enrollment_progress(student_id: int, course_id: int) -> int:
    total = int(scalar(
        "SELECT COUNT(*) AS c FROM course_modules WHERE course_id = ?",
        (course_id,),
        0
    ))
    if total == 0:
        pct = 0
    else:
        done = int(scalar(
            "SELECT COUNT(*) AS c FROM module_progress WHERE student_id = ? AND course_id = ?",
            (student_id, course_id),
            0
        ))
        pct = min(100, round((done / total) * 100))
    execute(
        "UPDATE enrollments SET progress_pct = ? WHERE student_id = ? AND course_id = ?",
        (pct, student_id, course_id)
    )
    return pct


def recalc_course_all_progress(course_id: int) -> None:
    rows = query_all("SELECT student_id FROM enrollments WHERE course_id = ?", (course_id,))
    for row in rows:
        recalc_enrollment_progress(row["student_id"], course_id)
