"""One-command Clean Production Reset — wipes ALL demo students, payments, chats, attendance & enquiries,
keeping ONLY the 6 official courses (+ syllabus modules) and your clean Owner account.

Usage:
    python reset_clean_db.py
"""
import os
from pathlib import Path

# Force clean production seeding mode
os.environ["SEED_DEMO_DATA"] = "false"

from config import Config  # noqa: E402
import db  # noqa: E402
from seed import seed_if_empty  # noqa: E402


def main():
    if Config.DB_BACKEND == "sqlite":
        p = Path(Config.SQLITE_PATH)
        for suffix in ("", "-wal", "-shm"):
            target = Path(str(p) + suffix)
            if target.exists():
                target.unlink()
        print(f"Removed old SQLite database: {p}")
    else:
        for table in (
            "chat_messages", "job_applications", "jobs", "enquiries", "notices",
            "certificates", "payments", "projects", "live_classes", "attendance",
            "submissions", "assignments", "materials", "module_progress",
            "enrollments", "batches", "course_modules", "courses", "otp_tokens", "users",
        ):
            db.execute(f"DELETE FROM {table}")
        print("Cleared all rows in MySQL database.")

    db._initialized = False
    db._sqlite_local = __import__("threading").local()
    db.init_db()
    seed_if_empty()
    print("Clean production database ready!")
    print(f"  Courses: {db.scalar('SELECT COUNT(*) FROM courses')}")
    print(f"  Users:   {db.scalar('SELECT COUNT(*) FROM users')} (Owner: {Config.OWNER_EMAIL})")


if __name__ == "__main__":
    main()
