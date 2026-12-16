"""
SocialFlow AI - database check and repair.
 
Run from the aiagentbackend folder with your venv active:
    python setup_db.py
 
What it does:
 1. Connects with the DATABASE_URL from your .env (the same login the backend uses).
 2. Checks every table the new screens need, and whether that login may use it.
 3. If something is missing, it asks for the postgres password (typed only in your own
    terminal, never shown or saved), then runs schema_012.sql if needed and gives
    your app login access to the tables, on exactly the database in .env.
 4. Checks again and prints OK.
It never deletes users or data.
"""
import getpass
import os
import sys
from pathlib import Path
 
import psycopg
from dotenv import load_dotenv
from psycopg.conninfo import conninfo_to_dict, make_conninfo
 
HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")
URL = os.environ.get("DATABASE_URL", "")
if not URL:
    sys.exit("DATABASE_URL is not set in aiagentbackend\\.env")
 
NEEDED = ["plans", "subscriptions", "payments", "api_usage", "ai_model_settings", "workflow_templates",
          "announcements", "announcement_views", "support_tickets", "ticket_messages", "password_resets"]
NEW_COLUMNS = [("users", "status"), ("users", "team_role"), ("users", "last_active_at"),
               ("content_jobs", "template_id"), ("content_jobs", "flagged"), ("audit_log", "ip")]
 
 
def check(conn):
    """Returns (app_user, database, problems) using the backend's own login."""
    cur = conn.execute("SELECT current_user, current_database()")
    user, db = cur.fetchone()
    problems = []
    for t in NEEDED:
        exists = conn.execute("SELECT to_regclass(%s) IS NOT NULL", (f"public.{t}",)).fetchone()[0]
        if not exists:
            problems.append(f"table {t} is missing")
            continue
        for priv in ("SELECT", "INSERT", "UPDATE", "DELETE"):
            if not conn.execute("SELECT has_table_privilege(current_user, %s, %s)", (f"public.{t}", priv)).fetchone()[0]:
                problems.append(f"{user} cannot {priv} on {t}")
                break
    for t, c in NEW_COLUMNS:
        ok = conn.execute("SELECT 1 FROM information_schema.columns WHERE table_schema='public' "
                          "AND table_name=%s AND column_name=%s", (t, c)).fetchone()
        if not ok:
            problems.append(f"column {t}.{c} is missing")
    return user, db, problems
 
 
def main():
    params = conninfo_to_dict(URL)
    print(f"Database in .env: {params.get('dbname')} on {params.get('host', 'localhost')}:{params.get('port', 5432)}")
    with psycopg.connect(URL, autocommit=True) as app:
        user, db, problems = check(app)
    print(f"Backend logs in as: {user}")
    if not problems:
        print("OK - every table is there and the backend may use it. Refresh the browser.")
        return
    print("Problems found:")
    for p in problems:
        print("  -", p)
 
    admin_user = input("\nPostgres admin user [postgres]: ").strip() or "postgres"
    if sys.stdin.isatty():
        pw = getpass.getpass(f"Password for {admin_user} (not shown): ")
    else:
        pw = sys.stdin.readline().strip()
    admin_params = {k: v for k, v in params.items() if k not in ("user", "password")}
    with psycopg.connect(make_conninfo(**admin_params, user=admin_user, password=pw), autocommit=True) as adm:
        if any("missing" in p for p in problems):
            sql = (HERE / "schema_012.sql").read_text(encoding="utf-8")
            print("Running schema_012.sql ...")
            adm.execute(sql)
        if user != admin_user:
            print(f"Giving {user} access ...")
            ident = psycopg.sql.Identifier(user)
            S = psycopg.sql.SQL
            adm.execute(S("GRANT USAGE ON SCHEMA public TO {}").format(ident))
            adm.execute(S("GRANT SELECT, INSERT, UPDATE, DELETE, REFERENCES ON ALL TABLES IN SCHEMA public TO {}").format(ident))
            adm.execute(S("GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO {}").format(ident))
            adm.execute(S("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {}").format(ident))
            adm.execute(S("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO {}").format(ident))
 
    with psycopg.connect(URL, autocommit=True) as app:
        _, _, problems = check(app)
    if problems:
        print("Still not fixed:")
        for p in problems:
            print("  -", p)
        sys.exit(1)
    print("OK - fixed. Refresh the browser (no restart needed).")
 
 
if __name__ == "__main__":
    import psycopg.sql  # noqa: F401
    main()
 