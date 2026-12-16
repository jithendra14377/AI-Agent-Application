-- schema_013: Super admin / admin roles, tab permissions, OTP password reset, Google sign-in.
-- The users table is NOT changed.
-- Run once after schema_012 (python setup_db.py does it for you). Safe to run again.
BEGIN;
 
-- ---------- 1. superadmins becomes admins, with a role ----------
-- Everyone already in the old superadmins table stays a SUPER ADMIN (the boss).
-- New client admins are created by the super admin from the Super Admin portal.
DO $$
BEGIN
  IF to_regclass('public.admins') IS NULL
     AND EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                 WHERE n.nspname = 'public' AND c.relname = 'superadmins' AND c.relkind = 'r') THEN
    ALTER TABLE superadmins RENAME TO admins;
  END IF;
END $$;
 
ALTER TABLE admins ADD COLUMN IF NOT EXISTS role VARCHAR(12) NOT NULL DEFAULT 'superadmin';
ALTER TABLE admins ALTER COLUMN role SET DEFAULT 'admin';
ALTER TABLE admins DROP CONSTRAINT IF EXISTS admins_role_check;
ALTER TABLE admins ADD CONSTRAINT admins_role_check CHECK (role IN ('superadmin', 'admin'));
ALTER TABLE admins ADD COLUMN IF NOT EXISTS company    VARCHAR(150) NOT NULL DEFAULT '';
ALTER TABLE admins ADD COLUMN IF NOT EXISTS phone      VARCHAR(30)  NOT NULL DEFAULT '';
ALTER TABLE admins ADD COLUMN IF NOT EXISTS created_by BIGINT REFERENCES admins(id) ON DELETE SET NULL;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE INDEX IF NOT EXISTS idx_admins_role ON admins (role);
 
-- Old scripts (create_superadmin.py) still say "superadmins": keep a view with that name.
DO $$
BEGIN
  IF to_regclass('public.superadmins') IS NULL THEN
    EXECUTE 'CREATE VIEW superadmins AS SELECT * FROM admins';
  END IF;
END $$;
 
-- ---------- 2. Which admin tabs each client admin may open ----------
-- Tab keys: dashboard, approvals, users, plans, usage, moderation, ai-models, integrations,
--           workflows, settings, reports, audit, announcements, support
CREATE TABLE IF NOT EXISTS admin_access_grants (            -- one row per approval / removal (the history)
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    admin_id    BIGINT       NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    action      VARCHAR(10)  NOT NULL CHECK (action IN ('grant', 'revoke')),
    tabs        TEXT[]       NOT NULL,
    amount      NUMERIC(12,2) NOT NULL DEFAULT 0,          -- what the client pays per month for this approval (INR)
    valid_until DATE,                                       -- NULL = no end date
    note        TEXT         NOT NULL DEFAULT '',
    approved_by BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_access_grants_admin ON admin_access_grants (admin_id, created_at DESC);
 
CREATE TABLE IF NOT EXISTS admin_tab_access (               -- what is switched on right now
    admin_id    BIGINT      NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    tab         VARCHAR(30) NOT NULL,
    grant_id    BIGINT REFERENCES admin_access_grants(id) ON DELETE SET NULL,
    valid_until DATE,
    granted_by  BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    granted_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (admin_id, tab)
);
 
CREATE TABLE IF NOT EXISTS admin_access_requests (          -- a client admin asks for locked tabs
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    admin_id    BIGINT      NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    tabs        TEXT[]      NOT NULL,
    message     TEXT        NOT NULL DEFAULT '',
    status      VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    decided_by  BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    decided_at  TIMESTAMPTZ,
    decision_note TEXT      NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_access_requests_status ON admin_access_requests (status, created_at DESC);
 
-- ---------- 3. Forgot password with a 6-digit code (OTP) ----------
CREATE TABLE IF NOT EXISTS password_otps (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email      VARCHAR(255) NOT NULL,
    code_hash  VARCHAR(64)  NOT NULL,                       -- sha256, the code itself is only in the email
    attempts   INT          NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ  NOT NULL,
    used_at    TIMESTAMPTZ,
    ip         VARCHAR(64),
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_otps_email ON password_otps (email, created_at DESC);
 
-- password_resets (schema_012) also stores the short reset ticket given after a correct OTP.
ALTER TABLE password_resets DROP CONSTRAINT IF EXISTS password_resets_account_kind_check;
ALTER TABLE password_resets ADD CONSTRAINT password_resets_account_kind_check
    CHECK (account_kind IN ('user', 'admin', 'email'));
ALTER TABLE password_resets ADD COLUMN IF NOT EXISTS email VARCHAR(255);
 
-- ---------- 4. Google sign-in (kept apart from the users table) ----------
CREATE TABLE IF NOT EXISTS user_identities (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id      BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider     VARCHAR(20)  NOT NULL,                     -- 'google'
    provider_sub VARCHAR(255) NOT NULL,                     -- Google's id for the person
    email        VARCHAR(255) NOT NULL DEFAULT '',
    avatar_url   TEXT         NOT NULL DEFAULT '',
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    last_login_at TIMESTAMPTZ,
    UNIQUE (provider, provider_sub)
);
CREATE INDEX IF NOT EXISTS idx_user_identities_user ON user_identities (user_id);
 
COMMIT;
 