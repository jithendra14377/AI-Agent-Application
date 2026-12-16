"""Which Admin Portal tabs each admin may open.
 
Super admins (admins.role = 'superadmin') may open every tab.
Client admins (admins.role = 'admin') may open only the tabs the super admin approved for them
(table admin_tab_access). A locked tab shows "You have to pay to use this tab" and its API calls answer 403.
"""
import re
import time
 
# key, label (same order as the Admin Portal menu)
TABS = [
    ("dashboard", "Admin Dashboard"),
    ("approvals", "Approval Workflows"),
    ("users", "User Management"),
    ("plans", "Plans & Subscriptions"),
    ("usage", "Usage & Quotas"),
    ("moderation", "Content Moderation"),
    ("ai-models", "AI Model Management"),
    ("integrations", "Integrations Management"),
    ("workflows", "Workflows (Templates)"),
    ("settings", "System Settings"),
    ("reports", "Reports & Analytics"),
    ("audit", "Audit Logs"),
    ("announcements", "Announcements"),
    ("support", "Support & Tickets"),
]
TAB_KEYS = [k for k, _ in TABS]
TAB_LABEL = dict(TABS)
DEFAULT_TABS = ["dashboard", "approvals"]   # every new client admin starts with these two
 
_cache: dict[int, tuple[float, str, set]] = {}
 
 
def forget(admin_id: int | None = None) -> None:
    if admin_id is None:
        _cache.clear()
    else:
        _cache.pop(admin_id, None)
 
 
def access_of(pool, admin_id: int) -> tuple[str, set]:
    """Returns (role, open tabs). Unknown or inactive admin -> ('', empty)."""
    hit = _cache.get(admin_id)
    if hit and time.time() - hit[0] < 5:
        return hit[1], hit[2]
    with pool.connection() as conn:
        row = conn.execute("SELECT role FROM admins WHERE id=%s AND is_active", (admin_id,)).fetchone()
        if not row:
            role, tabs = "", set()
        elif row["role"] == "superadmin":
            role, tabs = "superadmin", set(TAB_KEYS)
        else:
            role = "admin"
            tabs = {r["tab"] for r in conn.execute(
                "SELECT tab FROM admin_tab_access WHERE admin_id=%s AND (valid_until IS NULL OR valid_until >= CURRENT_DATE)",
                (admin_id,)).fetchall()}
    _cache[admin_id] = (time.time(), role, tabs)
    return role, tabs
 
 
# API path -> the tab(s) that must be open. Anything not listed stays open (login, notifications, health ...).
_ADMIN_SEG = {
    "overview": ("dashboard",),
    "approvals": ("approvals",),
    "users": ("users",),
    "plans": ("plans",), "subscriptions": ("plans",), "payments": ("plans",), "billing": ("plans",),
    "usage": ("usage",),
    "moderation": ("moderation",), "moderation-settings": ("moderation",),
    "ai-models": ("ai-models",),
    "integrations": ("integrations",),
    "templates": ("workflows",),
    "system-settings": ("settings",), "backups": ("settings",),
    "reports": ("reports",),
    "audit-logs": ("audit",),
    "announcements": ("announcements",),
    "support": ("support",),
}
_JOB_DECISION = re.compile(r"^/api/jobs/\d+/(approve|reject)$")
 
 
def tabs_needed(method: str, path: str) -> tuple[str, ...] | None:
    """The tabs that open this API call (any one of them is enough), or None when it is always open."""
    if path.startswith("/api/admin/"):
        seg = path[len("/api/admin/"):].split("/", 1)[0]
        if method == "GET" and path.rstrip("/") in ("/api/admin/plans", "/api/admin/admins"):
            return None  # plan and admin names are shown in drop-downs on other tabs
        return _ADMIN_SEG.get(seg)
    if path.rstrip("/") == "/api/approvals":
        return ("dashboard", "approvals")
    if _JOB_DECISION.match(path):
        return ("approvals", "moderation")
    if path.rstrip("/") == "/api/settings/workspace" and method != "GET":
        return ("settings",)
    return None
 