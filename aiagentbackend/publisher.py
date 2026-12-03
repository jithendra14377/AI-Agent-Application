"""Posts APPROVED content to each user's connected social accounts, right after the admin approves.
PUBLISH_MODE=dry_run (default): records what WOULD be posted. Nothing goes to a real account.
PUBLISH_MODE=live: uses the real adapters in ADAPTERS, added one platform at a time."""
import os
from datetime import datetime, timezone

from psycopg.types.json import Jsonb

from agent import PLATFORMS

NAMES = {"instagram": "Instagram", "facebook": "Facebook", "youtube": "YouTube",
         "linkedin": "LinkedIn", "x": "X (Twitter)", "tiktok": "TikTok"}

# platform -> function(connection_row, job_row) -> {"external_id": "..."}   (none are written yet)
ADAPTERS: dict = {}


def publish_mode() -> str:
    return "live" if os.environ.get("PUBLISH_MODE", "dry_run").strip().lower() == "live" else "dry_run"


def post_code(job_id: int) -> str:
    return f"POST-{100000 + job_id}"


def notify(conn, recipient_kind, recipient_id, ntype, tab, job_id, text):
    conn.execute(
        "INSERT INTO notifications (recipient_kind, recipient_id, kind, tab, job_id, text) VALUES (%s,%s,%s,%s,%s,%s)",
        (recipient_kind, recipient_id, ntype, tab, job_id, text),
    )


def notify_admins(conn, ntype, tab, job_id, text):
    for r in conn.execute("SELECT id FROM superadmins WHERE is_active").fetchall():
        notify(conn, "admin", r["id"], ntype, tab, job_id, text)


def _publish(pool, job_id):
    mode, code = publish_mode(), post_code(job_id)
    with pool.connection() as conn:
        job = conn.execute(
            "SELECT id, owner_id, status, seo_title, description, hashtags, copy_by_platform "
            "FROM content_jobs WHERE id=%s", (job_id,)).fetchone()
        if not job or job["status"] not in ("approved", "partly_failed"):
            return  # only approved content is ever posted
        accounts = {r["platform"]: r for r in conn.execute(
            "SELECT platform, account_name, mode FROM platform_connections WHERE user_id=%s",
            (job["owner_id"],)).fetchall()}
        conn.execute("UPDATE content_jobs SET status='publishing', updated_at=NOW() WHERE id=%s", (job_id,))

    results = {}
    for p in PLATFORMS:
        acct = accounts.get(p)
        if not acct:
            results[p] = ("skipped", None, "Not connected")
            continue
        try:
            if mode == "live":
                adapter = ADAPTERS.get(p)
                if not adapter:
                    raise RuntimeError("Real posting for this platform is not set up yet.")
                results[p] = ("posted", adapter(acct, job)["external_id"], None)
            else:
                results[p] = ("simulated", f"TEST-{p[:2].upper()}-{job_id}", None)
        except Exception as e:
            results[p] = ("failed", None, str(e)[:300])

    ok = [p for p, r in results.items() if r[0] in ("posted", "simulated")]
    bad = [p for p, r in results.items() if r[0] == "failed"]
    skipped = [p for p, r in results.items() if r[0] == "skipped"]
    final = "partly_failed" if bad else ("published" if ok else "approved")
    note = " (test mode: simulated, nothing went live)" if mode == "dry_run" else ""
    names = lambda ps: ", ".join(NAMES[p] for p in ps)

    if ok and not bad:
        text = f"POST ID: {code} was posted to all your connected social media platforms ({names(ok)}){note}."
    elif ok:
        text = f"POST ID: {code} was posted to {names(ok)}{note}, but failed on {names(bad)}."
    elif bad:
        text = f"POST ID: {code} could not be posted: {names(bad)} failed."
    else:
        text = f"POST ID: {code} is approved but was not posted: no social media account is connected. Open Integrations and connect first."
    if ok and skipped:
        text += f" Not posted to {names(skipped)} (not connected)."

    now = datetime.now(timezone.utc)
    with pool.connection() as conn:
        for p, (status, ext, err) in results.items():
            conn.execute(
                "INSERT INTO platform_posts (job_id, platform, status, external_id, error, posted_at) "
                "VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT (job_id, platform) DO UPDATE SET "
                "status=EXCLUDED.status, external_id=EXCLUDED.external_id, error=EXCLUDED.error, posted_at=EXCLUDED.posted_at",
                (job_id, p, status, ext, err, now if status in ("posted", "simulated") else None),
            )
        conn.execute("UPDATE content_jobs SET status=%s, updated_at=NOW() WHERE id=%s", (final, job_id))
        conn.execute("INSERT INTO audit_log (action, job_id, detail) VALUES ('job_posted',%s,%s)",
                     (job_id, Jsonb({"mode": mode, "ok": ok, "failed": bad, "skipped": skipped})))
        notify(conn, "user", job["owner_id"], "posted", "pending", job_id, text)


def publish_job(pool, job_id):
    try:
        _publish(pool, job_id)
    except Exception as e:
        print(f"[publisher] job {job_id} crashed: {e!r}")
        with pool.connection() as conn:
            conn.execute("UPDATE content_jobs SET status='approved', updated_at=NOW() WHERE id=%s AND status='publishing'", (job_id,))