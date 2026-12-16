"""System settings that the super admin changes on the System Settings screen.
 
They live inside the one workspace_settings row, under data["system"], so nothing else in that row changes.
get_system() is cached for a few seconds because the login, signup and request checks read it often.
"""
import copy
import time
 
from psycopg.types.json import Jsonb
 
SYSTEM_DEFAULTS = {
    "general": {"platform_description": "AI Social Media Agent Studio - Create, automate, and manage social media content with AI.",
                "platform_url": "http://localhost:3000", "default_theme": "dark"},
    "security": {"strong_passwords": False, "session_hours": 24, "max_login_attempts": 5},
    "users": {"default_role": "editor", "allow_signup": True, "require_approval": False},
    "smtp": {"host": "", "port": 587, "username": "", "password_enc": "", "from_email": "", "use_tls": True},
    "storage": {"total_quota_gb": 100, "allow_uploads": True},
    "automation": {"scheduled_publishing": True, "auto_retry": True},
    "advanced": {"maintenance_mode": False, "rate_limit_per_minute": 0},
    "quotas": {"enforce": True, "auto_suspend": False, "alerts": True,
               "global": {"ai_content": 1000000, "video": 200000, "storage_gb": 5000, "api_requests": 50000000, "workflows": 10000}},
    "moderation": {"auto_scan": True,
                   "blocked_words": ["kill", "murder", "terror", "bomb", "nude", "porn", "sex", "drugs", "cocaine",
                                     "gun", "weapon", "hate", "racist", "suicide", "gamble", "casino", "scam"]},
    "audit": {"retention_days": 365},
}
 
_cache = {"at": 0.0, "value": None}
 
 
def _merge(base: dict, extra: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in (extra or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out
 
 
def get_system(pool, fresh: bool = False) -> dict:
    if not fresh and _cache["value"] is not None and time.time() - _cache["at"] < 5:
        return _cache["value"]
    with pool.connection() as conn:
        row = conn.execute("SELECT data FROM workspace_settings WHERE id = 1").fetchone()
    data = ((row or {}).get("data") or {}).get("system") or {}
    value = _merge(SYSTEM_DEFAULTS, data)
    _cache.update(at=time.time(), value=value)
    return value
 
 
def save_system(pool, value: dict, admin_id: int | None = None) -> None:
    with pool.connection() as conn:
        row = conn.execute("SELECT data FROM workspace_settings WHERE id = 1").fetchone()
        data = dict((row or {}).get("data") or {})
        data["system"] = value
        conn.execute(
            "INSERT INTO workspace_settings (id, data) VALUES (1, %s) "
            "ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()", (Jsonb(data),))
    _cache.update(at=0.0, value=None)
 
 
def get_workspace(pool) -> dict:
    with pool.connection() as conn:
        row = conn.execute("SELECT data FROM workspace_settings WHERE id = 1").fetchone()
    return dict((row or {}).get("data") or {})
 