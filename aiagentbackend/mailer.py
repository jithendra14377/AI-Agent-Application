"""Sends email with the SMTP settings from System Settings (or SMTP_* values in .env).
 
The SMTP password is read from SMTP_PASSWORD in .env, or from the password saved on the System Settings
screen (encrypted with TOKEN_KEY). Nothing here prints a password.
"""
import os
import smtplib
import ssl
from email.message import EmailMessage
 
from settings_store import get_system
 
 
def _decrypt(value: str) -> str:
    if not value:
        return ""
    try:
        from social_oauth import decrypt
        return decrypt(value) or ""
    except Exception:
        return ""
 
 
def smtp_config(pool) -> dict:
    s = get_system(pool)["smtp"]
    return {
        "host": (s.get("host") or os.environ.get("SMTP_HOST", "")).strip(),
        "port": int(s.get("port") or os.environ.get("SMTP_PORT", 587) or 587),
        "username": (s.get("username") or os.environ.get("SMTP_USERNAME", "")).strip(),
        "password": os.environ.get("SMTP_PASSWORD", "").strip() or _decrypt(s.get("password_enc", "")),
        "from_email": (s.get("from_email") or os.environ.get("SMTP_FROM", "") or s.get("username") or "").strip(),
        "use_tls": bool(s.get("use_tls", True)),
    }
 
 
def smtp_ready(pool) -> bool:
    c = smtp_config(pool)
    return bool(c["host"] and c["from_email"])
 
 
def send_mail(pool, to: str, subject: str, text: str) -> tuple[bool, str]:
    """Returns (sent, error message)."""
    c = smtp_config(pool)
    if not (c["host"] and c["from_email"]):
        return False, "Email (SMTP) is not set up. Open System Settings > Email (SMTP)."
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = c["from_email"], to, subject
    msg.set_content(text)
    try:
        if c["port"] == 465:
            with smtplib.SMTP_SSL(c["host"], c["port"], timeout=20, context=ssl.create_default_context()) as s:
                if c["username"]:
                    s.login(c["username"], c["password"])
                s.send_message(msg)
        else:
            with smtplib.SMTP(c["host"], c["port"], timeout=20) as s:
                if c["use_tls"]:
                    s.starttls(context=ssl.create_default_context())
                if c["username"]:
                    s.login(c["username"], c["password"])
                s.send_message(msg)
        return True, ""
    except Exception as e:
        return False, f"{type(e).__name__}: {str(e)[:200]}"
 