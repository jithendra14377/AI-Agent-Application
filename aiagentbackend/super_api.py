"""Super Admin portal (/api/super/*) and the client admin's own access (/api/admin/my-access).
 
Roles:  super admin (the boss)  >  admin (a paying client)  >  user.
The super admin creates client admins, and approves which Admin Portal tabs each one may use and for how much.
"""
from datetime import date, datetime, timedelta, timezone
 
import bcrypt
import psycopg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
 
import access
from access import DEFAULT_TABS, TAB_KEYS, TAB_LABEL, TABS
 
 
class AdminIn(BaseModel):
    name: str
    email: str
    password: str
    company: str = ""
    phone: str = ""
 
 
class AdminEditIn(BaseModel):
    name: str | None = None
    company: str | None = None
    phone: str | None = None
    is_active: bool | None = None
    password: str | None = None
 
 
class GrantIn(BaseModel):
    tabs: list[str]
    amount: float = 0
    valid_until: str | None = None   # YYYY-MM-DD, empty = no end date
    note: str = ""
    request_id: int | None = None
 
 
class RevokeIn(BaseModel):
    tabs: list[str]
    note: str = ""
 
 
class DecisionIn(BaseModel):
    note: str = ""
 
 
class RequestIn(BaseModel):
    tabs: list[str]
    message: str = ""
 
 
def _clean_tabs(tabs: list[str]) -> list[str]:
    out = [t for t in dict.fromkeys(tabs) if t in TAB_KEYS]
    if not out:
        raise HTTPException(400, "Pick at least one tab.")
    return out
 
 
def _date_or_none(v: str | None):
    if not v:
        return None
    try:
        return date.fromisoformat(v[:10])
    except ValueError:
        raise HTTPException(400, "Dates must look like 2026-12-31.")
 
 
def _labels(tabs) -> str:
    return ", ".join(TAB_LABEL.get(t, t) for t in tabs)
 
 
def build_router(pool, current_user, audit, notify, check_password, email_re) -> APIRouter:
    r = APIRouter()
 
    def require_superadmin(user=Depends(current_user)):
        if user.get("kind") != "admin" or user.get("admin_role") != "superadmin":
            raise HTTPException(403, "Only the super admin can open this.")
        return user
 
    def require_any_admin(user=Depends(current_user)):
        if user.get("kind") != "admin":
            raise HTTPException(403, "Only admins can open this.")
        return user
 
    def notify_superadmins(conn, tab, text):
        for row in conn.execute("SELECT id FROM admins WHERE role='superadmin' AND is_active").fetchall():
            notify(conn, "admin", row["id"], "access_request", tab, None, text)
 
    def open_tabs(conn, aid):
        return conn.execute(
            "SELECT tab, valid_until, granted_at FROM admin_tab_access WHERE admin_id=%s "
            "AND (valid_until IS NULL OR valid_until >= CURRENT_DATE)", (aid,)).fetchall()
 
    def apply_grant(conn, aid, tabs, amount, valid_until, note, by):
        g = conn.execute(
            "INSERT INTO admin_access_grants (admin_id, action, tabs, amount, valid_until, note, approved_by) "
            "VALUES (%s,'grant',%s,%s,%s,%s,%s) RETURNING id", (aid, tabs, amount, valid_until, note, by)).fetchone()
        for t in tabs:
            conn.execute(
                "INSERT INTO admin_tab_access (admin_id, tab, grant_id, valid_until, granted_by) VALUES (%s,%s,%s,%s,%s) "
                "ON CONFLICT (admin_id, tab) DO UPDATE SET grant_id=EXCLUDED.grant_id, valid_until=EXCLUDED.valid_until, "
                "granted_by=EXCLUDED.granted_by, granted_at=NOW()", (aid, t, g["id"], valid_until, by))
        return g["id"]
 
    # ---------------- Dashboard ----------------
    @r.get("/api/super/overview")
    def overview(user=Depends(require_superadmin)):
        now = datetime.now(timezone.utc)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        with pool.connection() as conn:
            k = conn.execute(
                "SELECT COUNT(*) FILTER (WHERE role='admin') AS admins, "
                "COUNT(*) FILTER (WHERE role='admin' AND is_active) AS active, "
                "COUNT(*) FILTER (WHERE role='admin' AND NOT is_active) AS inactive, "
                "COUNT(*) FILTER (WHERE role='superadmin') AS supers, "
                "COUNT(*) FILTER (WHERE role='admin' AND created_at >= %s) AS new_month FROM admins", (month_start,)).fetchone()
            users = conn.execute("SELECT COUNT(*) AS n FROM users").fetchone()["n"]
            pending = conn.execute("SELECT COUNT(*) AS n FROM admin_access_requests WHERE status='pending'").fetchone()["n"]
            open_n = conn.execute(
                "SELECT COUNT(*) AS n FROM admin_tab_access x JOIN admins a ON a.id=x.admin_id "
                "WHERE a.role='admin' AND (x.valid_until IS NULL OR x.valid_until >= CURRENT_DATE)").fetchone()["n"]
            rev = conn.execute(
                "SELECT COALESCE(SUM(amount) FILTER (WHERE created_at >= %s),0) AS month, COALESCE(SUM(amount),0) AS total "
                "FROM admin_access_grants WHERE action='grant'", (month_start,)).fetchone()
            months = conn.execute(
                "SELECT to_char(date_trunc('month', created_at),'YYYY-MM') AS m, COALESCE(SUM(amount),0) AS amount, COUNT(*) AS n "
                "FROM admin_access_grants WHERE action='grant' AND created_at >= %s GROUP BY 1",
                (month_start - timedelta(days=160),)).fetchall()
            by_tab = conn.execute(
                "SELECT x.tab, COUNT(*) AS n FROM admin_tab_access x JOIN admins a ON a.id=x.admin_id "
                "WHERE a.role='admin' AND (x.valid_until IS NULL OR x.valid_until >= CURRENT_DATE) GROUP BY x.tab").fetchall()
            recent = conn.execute(
                "SELECT g.id, g.action, g.tabs, g.amount, g.valid_until, g.created_at, a.name, a.company, s.name AS by_name "
                "FROM admin_access_grants g JOIN admins a ON a.id=g.admin_id LEFT JOIN admins s ON s.id=g.approved_by "
                "ORDER BY g.created_at DESC LIMIT 8").fetchall()
            requests = conn.execute(
                "SELECT q.id, q.tabs, q.message, q.created_at, a.id AS admin_id, a.name, a.company FROM admin_access_requests q "
                "JOIN admins a ON a.id=q.admin_id WHERE q.status='pending' ORDER BY q.created_at DESC LIMIT 6").fetchall()
            top = conn.execute(
                "SELECT a.id, a.name, a.company, a.email, a.is_active, "
                "(SELECT COUNT(*) FROM admin_tab_access x WHERE x.admin_id=a.id AND (x.valid_until IS NULL OR x.valid_until >= CURRENT_DATE)) AS tabs, "
                "(SELECT COALESCE(SUM(amount),0) FROM admin_access_grants g WHERE g.admin_id=a.id AND g.action='grant') AS paid "
                "FROM admins a WHERE a.role='admin' ORDER BY paid DESC, a.created_at DESC LIMIT 6").fetchall()
        series = []
        y, m = month_start.year, month_start.month
        found = {row["m"]: row for row in months}
        for i in range(5, -1, -1):
            yy, mm = (y, m - i) if m - i > 0 else (y - 1, m - i + 12)
            key = f"{yy}-{mm:02d}"
            series.append({"month": key, "amount": float(found[key]["amount"]) if key in found else 0.0,
                           "grants": found[key]["n"] if key in found else 0})
        counts = {row["tab"]: row["n"] for row in by_tab}
        return {
            "kpi": {"admins": k["admins"], "active": k["active"], "inactive": k["inactive"], "superadmins": k["supers"],
                    "new_month": k["new_month"], "users": users, "pending": pending, "open_tabs": open_n,
                    "revenue_month": float(rev["month"]), "revenue_total": float(rev["total"])},
            "revenue": series,
            "by_tab": [{"tab": t, "label": TAB_LABEL[t], "admins": counts.get(t, 0)} for t in TAB_KEYS],
            "recent": [{**dict(x), "amount": float(x["amount"]), "labels": _labels(x["tabs"]),
                        "valid_until": x["valid_until"].isoformat() if x["valid_until"] else None,
                        "created_at": x["created_at"].isoformat()} for x in recent],
            "requests": [{**dict(x), "labels": _labels(x["tabs"]), "created_at": x["created_at"].isoformat()} for x in requests],
            "top": [{**dict(x), "paid": float(x["paid"])} for x in top],
        }
 
    # ---------------- Admins (clients) ----------------
    @r.get("/api/super/admins")
    def list_admins(q: str = "", status: str = "", user=Depends(require_superadmin)):
        where, p = ["TRUE"], []
        if q.strip():
            where.append("(a.name ILIKE %s OR a.email ILIKE %s OR a.company ILIKE %s)")
            p += [f"%{q.strip()}%"] * 3
        if status == "active":
            where.append("a.is_active")
        elif status == "inactive":
            where.append("NOT a.is_active")
        with pool.connection() as conn:
            rows = conn.execute(
                "SELECT a.id, a.name, a.email, a.company, a.phone, a.role, a.is_active, a.created_at, a.last_login_at, "
                "(SELECT COUNT(*) FROM admin_tab_access x WHERE x.admin_id=a.id AND (x.valid_until IS NULL OR x.valid_until >= CURRENT_DATE)) AS tabs, "
                "EXISTS (SELECT 1 FROM users u WHERE u.email=a.email) AS has_user "
                f"FROM admins a WHERE {' AND '.join(where)} ORDER BY a.role DESC, a.created_at DESC", p).fetchall()
        return [{**dict(x), "tabs": len(TAB_KEYS) if x["role"] == "superadmin" else x["tabs"],
                 "created_at": x["created_at"].isoformat(),
                 "last_login_at": x["last_login_at"].isoformat() if x["last_login_at"] else None} for x in rows]
 
    @r.post("/api/super/admins")
    def create_admin(body: AdminIn, user=Depends(require_superadmin)):
        name, email = body.name.strip(), body.email.strip().lower()
        if not (2 <= len(name) <= 100):
            raise HTTPException(400, "Name must be 2 to 100 characters.")
        if not email_re.match(email) or len(email) > 255:
            raise HTTPException(400, "Enter a valid email address.")
        check_password(body.password)
        pw_hash = bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode()
        try:
            with pool.connection() as conn:
                row = conn.execute(
                    "INSERT INTO admins (name, email, password_hash, role, company, phone, created_by) "
                    "VALUES (%s,%s,%s,'admin',%s,%s,%s) RETURNING id",
                    (name, email, pw_hash, body.company.strip()[:150], body.phone.strip()[:30], -user["id"])).fetchone()
                apply_grant(conn, row["id"], DEFAULT_TABS, 0, None, "Included with every admin account", -user["id"])
                audit(conn, user["id"], "admin_created", detail={"admin_id": row["id"], "email": email})
        except psycopg.errors.UniqueViolation:
            raise HTTPException(409, "An admin with this email already exists.")
        access.forget(row["id"])
        return {"id": row["id"]}
 
    @r.patch("/api/super/admins/{aid}")
    def edit_admin(aid: int, body: AdminEditIn, user=Depends(require_superadmin)):
        sets, p = [], []
        if body.name is not None:
            if not (2 <= len(body.name.strip()) <= 100):
                raise HTTPException(400, "Name must be 2 to 100 characters.")
            sets.append("name=%s"); p.append(body.name.strip())
        if body.company is not None:
            sets.append("company=%s"); p.append(body.company.strip()[:150])
        if body.phone is not None:
            sets.append("phone=%s"); p.append(body.phone.strip()[:30])
        if body.is_active is not None:
            if aid == -user["id"] and not body.is_active:
                raise HTTPException(400, "You cannot switch off your own account.")
            sets.append("is_active=%s"); p.append(body.is_active)
        if body.password:
            check_password(body.password)
            sets.append("password_hash=%s"); p.append(bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode())
        if not sets:
            return {"ok": True}
        with pool.connection() as conn:
            row = conn.execute(f"UPDATE admins SET {', '.join(sets)}, updated_at=NOW() WHERE id=%s RETURNING id",
                               (*p, aid)).fetchone()
            if row:
                audit(conn, user["id"], "admin_updated",
                      detail={"admin_id": aid, "fields": [s.split("=")[0] for s in sets if not s.startswith("password")]
                              + (["password"] if body.password else [])})
        if not row:
            raise HTTPException(404, "Admin not found.")
        access.forget(aid)
        return {"ok": True}
 
    # ---------------- Permissions ----------------
    @r.get("/api/super/tabs")
    def tab_catalog(user=Depends(require_superadmin)):
        return [{"key": k, "label": v, "default": k in DEFAULT_TABS} for k, v in TABS]
 
    @r.get("/api/super/permissions")
    def permissions(q: str = "", status: str = "all", date_from: str | None = None, date_to: str | None = None,
                    user=Depends(require_superadmin)):
        where, p = ["a.role='admin'"], []
        if q.strip():
            where.append("(a.name ILIKE %s OR a.email ILIKE %s OR a.company ILIKE %s)")
            p += [f"%{q.strip()}%"] * 3
        if status == "pending":
            where.append("EXISTS (SELECT 1 FROM admin_access_requests r WHERE r.admin_id=a.id AND r.status='pending')")
        elif status == "active":
            where.append("a.is_active")
        elif status == "inactive":
            where.append("NOT a.is_active")
        d1, d2 = _date_or_none(date_from), _date_or_none(date_to)
        last = "COALESCE((SELECT MAX(created_at) FROM admin_access_grants g WHERE g.admin_id=a.id), a.created_at)"
        if d1:
            where.append(f"{last}::date >= %s"); p.append(d1)
        if d2:
            where.append(f"{last}::date <= %s"); p.append(d2)
        with pool.connection() as conn:
            rows = conn.execute(
                "SELECT a.id, a.name, a.email, a.company, a.is_active, a.created_at, "
                f"{last} AS last_change, "
                "(SELECT array_agg(x.tab) FROM admin_tab_access x WHERE x.admin_id=a.id AND (x.valid_until IS NULL OR x.valid_until >= CURRENT_DATE)) AS tabs, "
                "(SELECT COUNT(*) FROM admin_access_requests r WHERE r.admin_id=a.id AND r.status='pending') AS pending, "
                "(SELECT amount FROM admin_access_grants g WHERE g.admin_id=a.id AND g.action='grant' ORDER BY created_at DESC LIMIT 1) AS last_amount "
                f"FROM admins a WHERE {' AND '.join(where)} ORDER BY pending DESC, last_change DESC", p).fetchall()
        return [{"id": x["id"], "name": x["name"], "email": x["email"], "company": x["company"], "is_active": x["is_active"],
                 "created_at": x["created_at"].isoformat(), "last_change": x["last_change"].isoformat(),
                 "tabs": [t for t in TAB_KEYS if t in (x["tabs"] or [])], "pending": x["pending"],
                 "last_amount": float(x["last_amount"]) if x["last_amount"] is not None else None} for x in rows]
 
    @r.get("/api/super/permissions/{aid}")
    def permission_detail(aid: int, user=Depends(require_superadmin)):
        with pool.connection() as conn:
            a = conn.execute("SELECT id, name, email, company, phone, role, is_active, created_at, last_login_at "
                             "FROM admins WHERE id=%s", (aid,)).fetchone()
            if not a:
                raise HTTPException(404, "Admin not found.")
            got = {x["tab"]: x for x in open_tabs(conn, aid)}
            history = conn.execute(
                "SELECT g.id, g.action, g.tabs, g.amount, g.valid_until, g.note, g.created_at, s.name AS by_name "
                "FROM admin_access_grants g LEFT JOIN admins s ON s.id=g.approved_by WHERE g.admin_id=%s "
                "ORDER BY g.created_at DESC LIMIT 50", (aid,)).fetchall()
            reqs = conn.execute(
                "SELECT q.id, q.tabs, q.message, q.status, q.created_at, q.decided_at, q.decision_note, s.name AS by_name "
                "FROM admin_access_requests q LEFT JOIN admins s ON s.id=q.decided_by WHERE q.admin_id=%s "
                "ORDER BY (q.status='pending') DESC, q.created_at DESC LIMIT 20", (aid,)).fetchall()
        is_super = a["role"] == "superadmin"
        return {
            "admin": {**dict(a), "created_at": a["created_at"].isoformat(),
                      "last_login_at": a["last_login_at"].isoformat() if a["last_login_at"] else None},
            "tabs": [{"key": k, "label": v, "granted": is_super or k in got,
                      "valid_until": got[k]["valid_until"].isoformat() if k in got and got[k]["valid_until"] else None,
                      "granted_at": got[k]["granted_at"].isoformat() if k in got else None} for k, v in TABS],
            "history": [{**dict(h), "amount": float(h["amount"]), "labels": _labels(h["tabs"]),
                         "valid_until": h["valid_until"].isoformat() if h["valid_until"] else None,
                         "created_at": h["created_at"].isoformat()} for h in history],
            "requests": [{**dict(q), "labels": _labels(q["tabs"]), "created_at": q["created_at"].isoformat(),
                          "decided_at": q["decided_at"].isoformat() if q["decided_at"] else None} for q in reqs],
        }
 
    @r.post("/api/super/permissions/{aid}/grant")
    def grant(aid: int, body: GrantIn, user=Depends(require_superadmin)):
        tabs = _clean_tabs(body.tabs)
        if body.amount < 0 or body.amount > 10_000_000:
            raise HTTPException(400, "Amount must be between 0 and 1,00,00,000.")
        until = _date_or_none(body.valid_until)
        if until and until < date.today():
            raise HTTPException(400, "The end date is in the past.")
        with pool.connection() as conn:
            a = conn.execute("SELECT id, role FROM admins WHERE id=%s", (aid,)).fetchone()
            if a and a["role"] == "admin":
                gid = apply_grant(conn, aid, tabs, round(body.amount, 2), until, body.note.strip()[:500], -user["id"])
                if body.request_id:
                    conn.execute("UPDATE admin_access_requests SET status='approved', decided_by=%s, decided_at=NOW() "
                                 "WHERE id=%s AND admin_id=%s AND status='pending'", (-user["id"], body.request_id, aid))
                else:  # approving tabs also answers any open request that asked for exactly those tabs
                    conn.execute("UPDATE admin_access_requests SET status='approved', decided_by=%s, decided_at=NOW() "
                                 "WHERE admin_id=%s AND status='pending' AND tabs <@ %s", (-user["id"], aid, tabs))
                notify(conn, "admin", aid, "access_granted", "access", None,
                       f"The super admin turned on: {_labels(tabs)}" + (f" (until {until.isoformat()})" if until else ""))
                audit(conn, user["id"], "admin_tabs_granted",
                      detail={"admin_id": aid, "tabs": tabs, "amount": body.amount, "grant_id": gid})
        if not a:
            raise HTTPException(404, "Admin not found.")
        if a["role"] != "admin":
            raise HTTPException(400, "A super admin already has every tab.")
        access.forget(aid)
        return {"ok": True}
 
    @r.post("/api/super/permissions/{aid}/revoke")
    def revoke(aid: int, body: RevokeIn, user=Depends(require_superadmin)):
        tabs = _clean_tabs(body.tabs)
        with pool.connection() as conn:
            a = conn.execute("SELECT id, role FROM admins WHERE id=%s", (aid,)).fetchone()
            if a and a["role"] == "admin":
                conn.execute("DELETE FROM admin_tab_access WHERE admin_id=%s AND tab = ANY(%s)", (aid, tabs))
                conn.execute("INSERT INTO admin_access_grants (admin_id, action, tabs, note, approved_by) "
                             "VALUES (%s,'revoke',%s,%s,%s)", (aid, tabs, body.note.strip()[:500], -user["id"]))
                notify(conn, "admin", aid, "access_removed", "access", None, f"The super admin turned off: {_labels(tabs)}")
                audit(conn, user["id"], "admin_tabs_revoked", detail={"admin_id": aid, "tabs": tabs})
        if not a:
            raise HTTPException(404, "Admin not found.")
        if a["role"] != "admin":
            raise HTTPException(400, "A super admin always keeps every tab.")
        access.forget(aid)
        return {"ok": True}
 
    @r.post("/api/super/requests/{rid}/reject")
    def reject_request(rid: int, body: DecisionIn, user=Depends(require_superadmin)):
        with pool.connection() as conn:
            row = conn.execute(
                "UPDATE admin_access_requests SET status='rejected', decided_by=%s, decided_at=NOW(), decision_note=%s "
                "WHERE id=%s AND status='pending' RETURNING admin_id, tabs", (-user["id"], body.note.strip()[:500], rid)).fetchone()
            if row:
                notify(conn, "admin", row["admin_id"], "access_rejected", "access", None,
                       f"Your request for {_labels(row['tabs'])} was not approved" + (f": {body.note.strip()}" if body.note.strip() else "."))
                audit(conn, user["id"], "admin_request_rejected", detail={"request_id": rid})
        if not row:
            raise HTTPException(404, "This request was already answered.")
        return {"ok": True}
 
    # ---------------- The client admin's own view ----------------
    @r.get("/api/admin/my-access")
    def my_access(user=Depends(require_any_admin)):
        role, tabs = access.access_of(pool, -user["id"])
        with pool.connection() as conn:
            pend = conn.execute("SELECT tabs, created_at FROM admin_access_requests WHERE admin_id=%s AND status='pending'",
                                (-user["id"],)).fetchall()
            until = {x["tab"]: x["valid_until"] for x in open_tabs(conn, -user["id"])} if role == "admin" else {}
        asked = {t: x["created_at"].isoformat() for x in pend for t in x["tabs"]}
        return {"role": role,
                "tabs": [{"key": k, "label": v, "open": k in tabs, "requested_at": asked.get(k),
                          "valid_until": until[k].isoformat() if until.get(k) else None} for k, v in TABS]}
 
    @r.post("/api/admin/request-access")
    def request_access(body: RequestIn, user=Depends(require_any_admin)):
        role, open_now = access.access_of(pool, -user["id"])
        if role != "admin":
            raise HTTPException(400, "Your account already has every tab.")
        tabs = [t for t in _clean_tabs(body.tabs) if t not in open_now]
        if not tabs:
            raise HTTPException(400, "These tabs are already open for you.")
        with pool.connection() as conn:
            dup = conn.execute("SELECT 1 FROM admin_access_requests WHERE admin_id=%s AND status='pending' AND tabs @> %s",
                               (-user["id"], tabs)).fetchone()
            if not dup:
                conn.execute("INSERT INTO admin_access_requests (admin_id, tabs, message) VALUES (%s,%s,%s)",
                             (-user["id"], tabs, body.message.strip()[:1000]))
                notify_superadmins(conn, "permissions", f"{user['name']} asked to use: {_labels(tabs)}")
                audit(conn, user["id"], "admin_access_requested", detail={"tabs": tabs})
        return {"ok": True, "already": bool(dup)}
 
    return r
 