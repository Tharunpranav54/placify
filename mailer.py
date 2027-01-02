"""Real SMTP Email sender for OTP verification & Password Reset (Gmail App Password ready)."""
import smtplib
from email.message import EmailMessage

from config import Config


def smtp_configured() -> bool:
    return bool(Config.SMTP_HOST and Config.SMTP_USER and Config.SMTP_PASSWORD)


def send_email(to_email: str, subject: str, html_body: str, text_body: str = "") -> bool:
    """Send an email via configured SMTP. Returns True if sent, False if not configured/failed."""
    if not smtp_configured():
        return False
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{Config.INSTITUTE_NAME} <{Config.SMTP_USER}>"
    msg["To"] = to_email
    msg.set_content(text_body or subject)
    msg.add_alternative(html_body, subtype="html")
    try:
        if Config.SMTP_PORT == 465:
            with smtplib.SMTP_SSL(Config.SMTP_HOST, Config.SMTP_PORT, timeout=10) as server:
                server.login(Config.SMTP_USER, Config.SMTP_PASSWORD)
                server.send_message(msg)
        else:
            with smtplib.SMTP(Config.SMTP_HOST, Config.SMTP_PORT, timeout=10) as server:
                server.starttls()
                server.login(Config.SMTP_USER, Config.SMTP_PASSWORD)
                server.send_message(msg)
        return True
    except Exception:
        return False


def send_otp_email(to_email: str, code: str, purpose: str = "verify") -> bool:
    title = "Verify Your Placify Account" if purpose == "verify" else "Reset Your Placify Password"
    html = f"""
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;border:1px solid #f0e6e1;border-radius:14px;padding:28px;background:#fff;">
      <h2 style="color:#c91424;margin:0 0 8px;">{Config.INSTITUTE_NAME}</h2>
      <p style="color:#555;font-size:13px;margin:0 0 20px;">{Config.INSTITUTE_TAGLINE}</p>
      <h3 style="margin:0 0 12px;">{title}</h3>
      <p style="font-size:14px;color:#333;">Your 6-digit verification code is:</p>
      <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#c91424;background:#fff1f2;padding:14px;border-radius:10px;text-align:center;margin:16px 0;">{code}</div>
      <p style="font-size:12px;color:#777;">This code expires in 15 minutes. If you did not request it, ignore this email.</p>
    </div>
    """
    return send_email(to_email, f"{title} — Code {code}", html, f"{title}: {code}")
