# """
# SocialFlow AI - change accounts from the terminal (backend folder, venv active).

#     python manage_accounts.py list              show every user and admin
#     python manage_accounts.py new-superadmin    create (or promote) the Super Admin; you type name and password here
#     python manage_accounts.py make-admin        turn an admin into a client Admin and (optionally) open all 14 tabs
#     python manage_accounts.py delete-user       delete ONE user from the users table (asks you to confirm)

# Passwords are typed here (not shown) and saved only as a bcrypt hash.
# Everything you do here is also written to the audit log and shows in the Super Admin > Permissions history.
# """
# import getpass
# import os
# import re
# import shutil
# import sys
# from pathlib import Path

# import bcrypt
# import psycopg
# from dotenv import load_dotenv
# from psycopg import sql
# from psycopg.rows import dict_row
# from psycopg.types.json import Jsonb

# HERE = Path(__file__).resolve().parent
# load_dotenv(HERE / ".env")
# URL = os.environ.get("DATABASE_URL", "")
# EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
# sys.path.insert(0, str(HERE))
# from access import TAB_KEYS, TAB_LABEL  # noqa: E402


# def connect():
#     if not URL:
#         sys.exit("DATABASE_URL is not set in aiagentbackend\\.env")
#     conn = psycopg.connect(URL, row_factory=dict_row)
#     if not conn.execute("SELECT to_regclass('public.admins') IS NOT NULL AS ok").fetchone()["ok"]:
#         sys.exit("The database is not updated yet. Run  python setup_db.py  first.")
#     return conn


# def ask_email(prompt):
#     email = input(prompt).strip().lower()
#     if not EMAIL_RE.match(email):
#         sys.exit("That is not a valid email address. Nothing was changed.")
#     return email


# def ask_password():
#     pw = getpass.getpass("Password (8+ characters, with a letter and a number; not shown): ")
#     if len(pw) < 8 or not re.search(r"[A-Za-z]", pw) or not re.search(r"\d", pw):
#         sys.exit("The password needs 8+ characters with a letter and a number. Nothing was changed.")
#     if getpass.getpass("Type the password again: ") != pw:
#         sys.exit("The two passwords are different. Nothing was changed.")
#     return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


# def yes(prompt):
#     return input(prompt + " [y/n]: ").strip().lower() in ("y", "yes")


# def audit(conn, action, detail):
#     try:
#         with conn.transaction():  # savepoint: if the audit row fails, the change itself still goes ahead
#             conn.execute("INSERT INTO audit_log (actor_id, action, detail) VALUES (NULL, %s, %s)",
#                          (action, Jsonb({"by": "manage_accounts.py", **detail})))
#     except psycopg.Error:
#         pass


# def cmd_list():
#     with connect() as conn:
#         print("\nADMINS (Super Admin and client Admins)")
#         for a in conn.execute("SELECT id, name, email, role, company, is_active FROM admins ORDER BY role DESC, id"):
#             tabs = "all tabs" if a["role"] == "superadmin" else str(conn.execute(
#                 "SELECT COUNT(*) AS n FROM admin_tab_access WHERE admin_id=%s AND (valid_until IS NULL OR valid_until >= CURRENT_DATE)",
#                 (a["id"],)).fetchone()["n"]) + " tabs"
#             print(f"  #{a['id']:<4} {a['role']:<10} {a['name']:<22} {a['email']:<36} {tabs:<9} {'active' if a['is_active'] else 'OFF'}")
#         print("\nUSERS")
#         for u in conn.execute("SELECT id, name, email FROM users ORDER BY id"):
#             print(f"  #{u['id']:<4} {u['name']:<22} {u['email']}")
#         print()


# def cmd_new_superadmin():
#     name = input("Super Admin name: ").strip()
#     if not 2 <= len(name) <= 100:
#         sys.exit("The name must be 2 to 100 characters. Nothing was changed.")
#     email = ask_email("Super Admin email: ")
#     pw_hash = ask_password()
#     with connect() as conn:
#         row = conn.execute("SELECT id, role FROM admins WHERE email=%s", (email,)).fetchone()
#         if row:
#             conn.execute("UPDATE admins SET name=%s, password_hash=%s, role='superadmin', is_active=TRUE, updated_at=NOW() "
#                          "WHERE id=%s", (name, pw_hash, row["id"]))
#             conn.execute("DELETE FROM admin_tab_access WHERE admin_id=%s", (row["id"],))  # a super admin always has every tab
#             print(f"OK - {email} already had an admin account. It is now the Super Admin with the new name and password.")
#         else:
#             conn.execute("INSERT INTO admins (name, email, password_hash, role) VALUES (%s,%s,%s,'superadmin')",
#                          (name, email, pw_hash))
#             print(f"OK - Super Admin created: {name} <{email}>")
#         audit(conn, "superadmin_created", {"email": email})
#     print("Sign in with this email on the normal login page. You land on the Super Admin portal (/super/dashboard).")


# def cmd_make_admin():
#     email = ask_email("Email of the admin account to turn into a client Admin: ")
#     with connect() as conn:
#         a = conn.execute("SELECT id, name, role, company FROM admins WHERE email=%s", (email,)).fetchone()
#         if not a:
#             sys.exit(f"No admin account has the email {email}. Run  python manage_accounts.py list  to see them.")
#         others = conn.execute("SELECT COUNT(*) AS n FROM admins WHERE role='superadmin' AND is_active AND id<>%s",
#                               (a["id"],)).fetchone()["n"]
#         if a["role"] == "superadmin" and not others:
#             sys.exit("This is the only Super Admin. Create the new one first:  python manage_accounts.py new-superadmin")
#         boss = conn.execute("SELECT id FROM admins WHERE role='superadmin' AND is_active AND id<>%s ORDER BY id LIMIT 1",
#                             (a["id"],)).fetchone()
#         company = input(f"Company name for {a['name']} (press Enter to keep '{a['company'] or ''}'): ").strip() or a["company"]
#         all_tabs = yes(f"Turn on ALL {len(TAB_KEYS)} Admin Portal tabs for {a['name']}?")
#         conn.execute("UPDATE admins SET role='admin', company=%s, updated_at=NOW() WHERE id=%s", (company, a["id"]))
#         tabs = list(TAB_KEYS) if all_tabs else ["dashboard", "approvals"]
#         g = conn.execute("INSERT INTO admin_access_grants (admin_id, action, tabs, amount, note, approved_by) "
#                          "VALUES (%s,'grant',%s,0,%s,%s) RETURNING id",
#                          (a["id"], tabs, "Set up from manage_accounts.py", boss["id"] if boss else None)).fetchone()
#         for t in tabs:
#             conn.execute("INSERT INTO admin_tab_access (admin_id, tab, grant_id, valid_until, granted_by) VALUES (%s,%s,%s,NULL,%s) "
#                          "ON CONFLICT (admin_id, tab) DO UPDATE SET grant_id=EXCLUDED.grant_id, valid_until=NULL, granted_at=NOW()",
#                          (a["id"], t, g["id"], boss["id"] if boss else None))
#         audit(conn, "admin_role_changed", {"email": email, "role": "admin", "tabs": tabs})
#     print(f"OK - {a['name']} <{email}> is now a client Admin with: {', '.join(TAB_LABEL[t] for t in tabs)}")
#     print("The Super Admin can add or remove tabs any time in Super Admin > Permissions.")


# def cmd_delete_user():
#     email = ask_email("Email of the USER to delete (users table): ")
#     with connect() as conn:
#         u = conn.execute("SELECT id, name, email FROM users WHERE email=%s", (email,)).fetchone()
#         if not u:
#             sys.exit(f"No user has the email {email}. Nothing was changed.")
#         uid = u["id"]
#         jobs = [r["id"] for r in conn.execute("SELECT id FROM content_jobs WHERE owner_id=%s", (uid,))]
#         print(f"\nThis deletes the user #{uid} {u['name']} <{email}> and their {len(jobs)} content item(s).")
#         print("Admin accounts with the same email are NOT touched. This cannot be undone.")
#         if input("Type DELETE to confirm: ").strip() != "DELETE":
#             sys.exit("Cancelled. Nothing was changed.")
#         # every column that points at users(id) without ON DELETE: clear it (or remove the row if it must have a user)
#         fks = conn.execute("""
#             SELECT c.conrelid::regclass::text AS table_name, a.attname AS column_name,
#                    CASE WHEN a.attnotnull THEN 'NO' ELSE 'YES' END AS is_nullable
#             FROM pg_constraint c
#             JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
#             WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass AND c.confdeltype IN ('a', 'r')
#         """).fetchall()
#         conn.execute("DELETE FROM notifications WHERE recipient_kind='user' AND recipient_id=%s", (uid,))
#         for fk in fks:
#             if (fk["table_name"], fk["column_name"]) == ("content_jobs", "owner_id"):
#                 continue
#             q = "UPDATE {t} SET {c}=NULL WHERE {c}=%s" if fk["is_nullable"] == "YES" else "DELETE FROM {t} WHERE {c}=%s"
#             conn.execute(sql.SQL(q).format(t=sql.Identifier(fk["table_name"].split(".")[-1]), c=sql.Identifier(fk["column_name"])), (uid,))
#         conn.execute("DELETE FROM content_jobs WHERE owner_id=%s", (uid,))
#         conn.execute("DELETE FROM users WHERE id=%s", (uid,))
#         audit(conn, "user_deleted", {"user_id": uid, "email": email, "content_deleted": len(jobs)})
#     storage = HERE / "storage"
#     for jid in jobs:
#         shutil.rmtree(storage / f"job_{jid}", ignore_errors=True)
#         shutil.rmtree(storage / "uploads" / f"job_{jid}", ignore_errors=True)
#     for f in (storage / "avatars").glob(f"user_{uid}.*"):
#         f.unlink(missing_ok=True)
#     print(f"OK - user {u['name']} <{email}> deleted.")


# COMMANDS = {"list": cmd_list, "new-superadmin": cmd_new_superadmin, "make-admin": cmd_make_admin, "delete-user": cmd_delete_user}

# if __name__ == "__main__":
#     if len(sys.argv) != 2 or sys.argv[1] not in COMMANDS:
#         print(__doc__)
#         sys.exit(1)
#     try:
#         COMMANDS[sys.argv[1]]()
#     except psycopg.Error as e:
#         sys.exit(f"Database error, nothing was changed: {str(e).splitlines()[0]}")



"""
SocialFlow AI - change accounts from the terminal (backend folder, venv active).

    python manage_accounts.py list              show every user and admin
    python manage_accounts.py new-superadmin    create (or promote) the Super Admin; you type name and password here
    python manage_accounts.py make-admin        turn an admin into a client Admin and (optionally) open all 14 tabs
    python manage_accounts.py users             show the users table in detail (newest first, Google sign-ups, duplicates)
    python manage_accounts.py delete-user       delete ONE user from the users table by email or #id (asks you to confirm)

Passwords are typed here (not shown) and saved only as a bcrypt hash.
Everything you do here is also written to the audit log and shows in the Super Admin > Permissions history.
"""
import getpass
import os
import re
import shutil
import sys
from pathlib import Path

import bcrypt
import psycopg
from dotenv import load_dotenv
from psycopg import sql
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")
URL = os.environ.get("DATABASE_URL", "")
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
sys.path.insert(0, str(HERE))
from access import TAB_KEYS, TAB_LABEL  # noqa: E402


def connect():
    if not URL:
        sys.exit("DATABASE_URL is not set in aiagentbackend\\.env")
    conn = psycopg.connect(URL, row_factory=dict_row)
    if not conn.execute("SELECT to_regclass('public.admins') IS NOT NULL AS ok").fetchone()["ok"]:
        sys.exit("The database is not updated yet. Run  python setup_db.py  first.")
    return conn


def ask_email(prompt):
    email = input(prompt).strip().lower()
    if not EMAIL_RE.match(email):
        sys.exit("That is not a valid email address. Nothing was changed.")
    return email


def ask_password():
    pw = getpass.getpass("Password (8+ characters, with a letter and a number; not shown): ")
    if len(pw) < 8 or not re.search(r"[A-Za-z]", pw) or not re.search(r"\d", pw):
        sys.exit("The password needs 8+ characters with a letter and a number. Nothing was changed.")
    if getpass.getpass("Type the password again: ") != pw:
        sys.exit("The two passwords are different. Nothing was changed.")
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def yes(prompt):
    return input(prompt + " [y/n]: ").strip().lower() in ("y", "yes")


def audit(conn, action, detail):
    try:
        with conn.transaction():  # savepoint: if the audit row fails, the change itself still goes ahead
            conn.execute("INSERT INTO audit_log (actor_id, action, detail) VALUES (NULL, %s, %s)",
                         (action, Jsonb({"by": "manage_accounts.py", **detail})))
    except psycopg.Error:
        pass


def cmd_list():
    with connect() as conn:
        print("\nADMINS (Super Admin and client Admins)")
        for a in conn.execute("SELECT id, name, email, role, company, is_active FROM admins ORDER BY role DESC, id"):
            tabs = "all tabs" if a["role"] == "superadmin" else str(conn.execute(
                "SELECT COUNT(*) AS n FROM admin_tab_access WHERE admin_id=%s AND (valid_until IS NULL OR valid_until >= CURRENT_DATE)",
                (a["id"],)).fetchone()["n"]) + " tabs"
            print(f"  #{a['id']:<4} {a['role']:<10} {a['name']:<22} {a['email']:<36} {tabs:<9} {'active' if a['is_active'] else 'OFF'}")
        print("\nUSERS")
        for u in conn.execute("SELECT id, name, email FROM users ORDER BY id"):
            print(f"  #{u['id']:<4} {u['name']:<22} {u['email']}")
        print()


def cmd_new_superadmin():
    name = input("Super Admin name: ").strip()
    if not 2 <= len(name) <= 100:
        sys.exit("The name must be 2 to 100 characters. Nothing was changed.")
    email = ask_email("Super Admin email: ")
    pw_hash = ask_password()
    with connect() as conn:
        row = conn.execute("SELECT id, role FROM admins WHERE email=%s", (email,)).fetchone()
        if row:
            conn.execute("UPDATE admins SET name=%s, password_hash=%s, role='superadmin', is_active=TRUE, updated_at=NOW() "
                         "WHERE id=%s", (name, pw_hash, row["id"]))
            conn.execute("DELETE FROM admin_tab_access WHERE admin_id=%s", (row["id"],))  # a super admin always has every tab
            print(f"OK - {email} already had an admin account. It is now the Super Admin with the new name and password.")
        else:
            conn.execute("INSERT INTO admins (name, email, password_hash, role) VALUES (%s,%s,%s,'superadmin')",
                         (name, email, pw_hash))
            print(f"OK - Super Admin created: {name} <{email}>")
        audit(conn, "superadmin_created", {"email": email})
    print("Sign in with this email on the normal login page. You land on the Super Admin portal (/super/dashboard).")


def cmd_make_admin():
    email = ask_email("Email of the admin account to turn into a client Admin: ")
    with connect() as conn:
        a = conn.execute("SELECT id, name, role, company FROM admins WHERE email=%s", (email,)).fetchone()
        if not a:
            sys.exit(f"No admin account has the email {email}. Run  python manage_accounts.py list  to see them.")
        others = conn.execute("SELECT COUNT(*) AS n FROM admins WHERE role='superadmin' AND is_active AND id<>%s",
                              (a["id"],)).fetchone()["n"]
        if a["role"] == "superadmin" and not others:
            sys.exit("This is the only Super Admin. Create the new one first:  python manage_accounts.py new-superadmin")
        boss = conn.execute("SELECT id FROM admins WHERE role='superadmin' AND is_active AND id<>%s ORDER BY id LIMIT 1",
                            (a["id"],)).fetchone()
        company = input(f"Company name for {a['name']} (press Enter to keep '{a['company'] or ''}'): ").strip() or a["company"]
        all_tabs = yes(f"Turn on ALL {len(TAB_KEYS)} Admin Portal tabs for {a['name']}?")
        conn.execute("UPDATE admins SET role='admin', company=%s, updated_at=NOW() WHERE id=%s", (company, a["id"]))
        tabs = list(TAB_KEYS) if all_tabs else ["dashboard", "approvals"]
        g = conn.execute("INSERT INTO admin_access_grants (admin_id, action, tabs, amount, note, approved_by) "
                         "VALUES (%s,'grant',%s,0,%s,%s) RETURNING id",
                         (a["id"], tabs, "Set up from manage_accounts.py", boss["id"] if boss else None)).fetchone()
        for t in tabs:
            conn.execute("INSERT INTO admin_tab_access (admin_id, tab, grant_id, valid_until, granted_by) VALUES (%s,%s,%s,NULL,%s) "
                         "ON CONFLICT (admin_id, tab) DO UPDATE SET grant_id=EXCLUDED.grant_id, valid_until=NULL, granted_at=NOW()",
                         (a["id"], t, g["id"], boss["id"] if boss else None))
        audit(conn, "admin_role_changed", {"email": email, "role": "admin", "tabs": tabs})
    print(f"OK - {a['name']} <{email}> is now a client Admin with: {', '.join(TAB_LABEL[t] for t in tabs)}")
    print("The Super Admin can add or remove tabs any time in Super Admin > Permissions.")


def cmd_users():
    with connect() as conn:
        rows = conn.execute("""
            SELECT u.id, u.name, u.email, u.created_at, u.status, u.is_active,
                   EXISTS (SELECT 1 FROM user_identities i WHERE i.user_id=u.id AND i.provider='google') AS google,
                   (SELECT a.role FROM admins a WHERE LOWER(TRIM(a.email))=LOWER(TRIM(u.email)) LIMIT 1) AS admin_role,
                   COUNT(*) OVER (PARTITION BY LOWER(TRIM(u.email))) AS same_email
            FROM users u ORDER BY u.created_at DESC, u.id DESC""").fetchall()
        print(f"\nUSERS TABLE - {len(rows)} row(s), newest first\n")
        print(f"  {'#id':<6}{'created (UTC)':<18}{'name':<22}{'email':<36}{'state':<10}{'google':<8}notes")
        for r in rows:
            notes = []
            if r["admin_role"]:
                notes.append(f"ALSO {r['admin_role'].upper()} - should not be a user?")
            if r["same_email"] > 1:
                notes.append("DUPLICATE email")
            if r["email"] != r["email"].strip().lower():
                notes.append("email has spaces/capitals")
            state = r["status"] or ("active" if r["is_active"] else "off")
            print(f"  #{r['id']:<5}{r['created_at']:%Y-%m-%d %H:%M}  {r['name'][:21]:<22}{repr(r['email'])[1:-1][:35]:<36}"
                  f"{state:<10}{'yes' if r['google'] else '-':<8}{'; '.join(notes)}")
        print("\nTo delete one:  python manage_accounts.py delete-user   then type the email or the #id (e.g. #12)\n")


def cmd_delete_user():
    who = input("Email or #id of the USER to delete (users table): ").strip()
    with connect() as conn:
        if who.lstrip("#").isdigit():
            found = conn.execute("SELECT id, name, email FROM users WHERE id=%s", (int(who.lstrip("#")),)).fetchall()
        else:
            if not EMAIL_RE.match(who.lower()):
                sys.exit("That is not a valid email address or #id. Nothing was changed.")
            found = conn.execute("SELECT id, name, email FROM users WHERE LOWER(TRIM(email))=%s ORDER BY id",
                                 (who.lower(),)).fetchall()
        if not found:
            sys.exit(f"No user matches {who}. Nothing was changed.")
        if len(found) > 1:
            print("\nMore than one user row has this email:")
            for f in found:
                print(f"  #{f['id']:<5} {f['name']:<22} {f['email']!r}")
            sys.exit("Run delete-user again and type the #id of the row you want to delete. Nothing was changed.")
        u = found[0]
        uid, email = u["id"], u["email"]
        jobs = [r["id"] for r in conn.execute("SELECT id FROM content_jobs WHERE owner_id=%s", (uid,))]
        print(f"\nThis deletes the user #{uid} {u['name']} <{email}> and their {len(jobs)} content item(s).")
        print("Admin accounts with the same email are NOT touched. This cannot be undone.")
        if input("Type DELETE to confirm: ").strip() != "DELETE":
            sys.exit("Cancelled. Nothing was changed.")
        # every column that points at users(id) without ON DELETE: clear it (or remove the row if it must have a user)
        fks = conn.execute("""
            SELECT c.conrelid::regclass::text AS table_name, a.attname AS column_name,
                   CASE WHEN a.attnotnull THEN 'NO' ELSE 'YES' END AS is_nullable
            FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
            WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass AND c.confdeltype IN ('a', 'r')
        """).fetchall()
        conn.execute("DELETE FROM notifications WHERE recipient_kind='user' AND recipient_id=%s", (uid,))
        for fk in fks:
            if (fk["table_name"], fk["column_name"]) == ("content_jobs", "owner_id"):
                continue
            q = "UPDATE {t} SET {c}=NULL WHERE {c}=%s" if fk["is_nullable"] == "YES" else "DELETE FROM {t} WHERE {c}=%s"
            conn.execute(sql.SQL(q).format(t=sql.Identifier(fk["table_name"].split(".")[-1]), c=sql.Identifier(fk["column_name"])), (uid,))
        conn.execute("DELETE FROM content_jobs WHERE owner_id=%s", (uid,))
        conn.execute("DELETE FROM users WHERE id=%s", (uid,))
        audit(conn, "user_deleted", {"user_id": uid, "email": email, "content_deleted": len(jobs)})
    storage = HERE / "storage"
    for jid in jobs:
        shutil.rmtree(storage / f"job_{jid}", ignore_errors=True)
        shutil.rmtree(storage / "uploads" / f"job_{jid}", ignore_errors=True)
    for f in (storage / "avatars").glob(f"user_{uid}.*"):
        f.unlink(missing_ok=True)
    print(f"OK - user {u['name']} <{email}> deleted.")


COMMANDS = {"list": cmd_list, "new-superadmin": cmd_new_superadmin, "make-admin": cmd_make_admin, "delete-user": cmd_delete_user, "users": cmd_users}

if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in COMMANDS:
        print(__doc__)
        sys.exit(1)
    try:
        COMMANDS[sys.argv[1]]()
    except psycopg.Error as e:
        sys.exit(f"Database error, nothing was changed: {str(e).splitlines()[0]}")