"""Placify configuration — environment-driven for local SQLite WAL or production MySQL."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def _load_dotenv_file(path: Path) -> None:
    if not path.exists():
        return
    try:
        for raw_line in path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
    except OSError:
        pass


_load_dotenv_file(BASE_DIR / ".env")


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "placify-dev-secret-change-in-production-2027")
    TOKEN_TTL_SECONDS = int(os.environ.get("TOKEN_TTL_SECONDS", 60 * 60 * 24 * 7))  # 7 days

    # Database backend: "sqlite" (default, zero-config WAL mode) or "mysql" (pooled, 1000+ users)
    DB_BACKEND = os.environ.get("DB_BACKEND", "sqlite").strip().lower()
    SQLITE_PATH = os.environ.get("SQLITE_PATH", str(BASE_DIR / "placify.db"))

    # MySQL settings (used when DB_BACKEND=mysql)
    MYSQL_HOST = os.environ.get("MYSQL_HOST", "127.0.0.1")
    MYSQL_PORT = int(os.environ.get("MYSQL_PORT", "3306"))
    MYSQL_USER = os.environ.get("MYSQL_USER", "root")
    MYSQL_PASSWORD = os.environ.get("MYSQL_PASSWORD", "")
    MYSQL_DATABASE = os.environ.get("MYSQL_DATABASE", "placify")
    MYSQL_POOL_SIZE = int(os.environ.get("MYSQL_POOL_SIZE", "32"))

    # File uploads
    UPLOAD_FOLDER = os.environ.get("UPLOAD_FOLDER", str(BASE_DIR / "uploads"))
    MAX_CONTENT_LENGTH = int(os.environ.get("MAX_CONTENT_LENGTH", 25 * 1024 * 1024))  # 25 MB
    ALLOWED_UPLOAD_EXT = {
        "pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "txt", "csv",
        "png", "jpg", "jpeg", "webp", "gif", "zip", "mp4", "webm"
    }

    # CORS (restrict to your domain in production)
    CORS_ORIGINS = os.environ.get("CORS_ORIGINS", "*")

    # Security / Rate limiting
    LOGIN_MAX_ATTEMPTS = int(os.environ.get("LOGIN_MAX_ATTEMPTS", "10"))
    LOGIN_WINDOW_SECONDS = int(os.environ.get("LOGIN_WINDOW_SECONDS", "300"))
    DEV_EXPOSE_OTP = os.environ.get("DEV_EXPOSE_OTP", "true").strip().lower() == "true"

    # Clean Production Mode: set SEED_DEMO_DATA=false before live publish (only 6 courses + Owner account created)
    SEED_DEMO_DATA = os.environ.get("SEED_DEMO_DATA", "true").strip().lower() == "true"
    OWNER_NAME = os.environ.get("OWNER_NAME", "Tharun")
    OWNER_EMAIL = os.environ.get("OWNER_EMAIL", "placify1028@gmail.com")
    OWNER_PASSWORD = os.environ.get("OWNER_PASSWORD", "Placify@123")

    # Secret Staff Invite Codes (share ONLY with your crew so Admin/Trainer/HR can self-register securely)
    ADMIN_INVITE_CODE = os.environ.get("ADMIN_INVITE_CODE", "PLACIFY-ADMIN-2027")
    TRAINER_INVITE_CODE = os.environ.get("TRAINER_INVITE_CODE", "PLACIFY-TRAINER-2027")
    HR_INVITE_CODE = os.environ.get("HR_INVITE_CODE", "PLACIFY-HR-2027")

    # Server
    HOST = os.environ.get("HOST", "0.0.0.0")
    PORT = int(os.environ.get("PORT", "5000"))
    DEBUG = os.environ.get("FLASK_DEBUG", "false").strip().lower() == "true"

    # Institute Branding (easy to customize via .env without touching code)
    INSTITUTE_NAME = os.environ.get("INSTITUTE_NAME", "Placify Institute")
    INSTITUTE_TAGLINE = os.environ.get("INSTITUTE_TAGLINE", "Shaping your skills for success")
    INSTITUTE_EMAIL = os.environ.get("INSTITUTE_EMAIL", "placify1028@gmail.com")
    INSTITUTE_PHONE = os.environ.get("INSTITUTE_PHONE", "+91 98765 43210")
    INSTITUTE_ADDRESS = os.environ.get("INSTITUTE_ADDRESS", "Bengaluru, Karnataka, India")
    INSTITUTE_MAP_URL = os.environ.get(
        "INSTITUTE_MAP_URL",
        "https://maps.google.com/?q=Bengaluru,Karnataka,India"
    )
    INSTAGRAM_URL = os.environ.get(
        "INSTAGRAM_URL",
        "https://www.instagram.com/placify.institute?utm_source=qr&hvrq=ZzJ4ZDNkMTZkMTZ1"
    )
    WHATSAPP_NUMBER = os.environ.get("WHATSAPP_NUMBER", "919876543210")

    # Optional Integrations (leave blank to run clean fallback mode)
    GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
    SMTP_HOST = os.environ.get("SMTP_HOST", "smtp.gmail.com").strip()
    SMTP_PORT = int(os.environ.get("SMTP_PORT", "465"))
    SMTP_USER = os.environ.get("SMTP_USER", "").strip()
    SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "").strip()
    RAZORPAY_KEY_ID = os.environ.get("RAZORPAY_KEY_ID", "").strip()
    RAZORPAY_KEY_SECRET = os.environ.get("RAZORPAY_KEY_SECRET", "").strip()
