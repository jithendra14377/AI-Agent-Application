-- schema_008: social connections, notifications, posting results
BEGIN;

CREATE TABLE IF NOT EXISTS platform_connections (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform     VARCHAR(20) NOT NULL CHECK (platform IN ('instagram','facebook','youtube','linkedin','x','tiktok')),
    account_name VARCHAR(120) NOT NULL,
    mode         VARCHAR(10) NOT NULL DEFAULT 'test' CHECK (mode IN ('test','live')),
    token_enc    TEXT,  -- stays empty until real "Sign in with ..." is added. Passwords are never stored.
    connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, platform)
);

CREATE TABLE IF NOT EXISTS notifications (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    recipient_kind VARCHAR(10) NOT NULL CHECK (recipient_kind IN ('user','admin')),
    recipient_id   BIGINT NOT NULL,
    kind           VARCHAR(30) NOT NULL,
    tab            VARCHAR(30) NOT NULL,
    job_id         BIGINT REFERENCES content_jobs(id) ON DELETE CASCADE,
    text           TEXT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at        TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_notif_recipient ON notifications (recipient_kind, recipient_id, read_at, created_at DESC);

ALTER TABLE platform_posts DROP CONSTRAINT IF EXISTS platform_posts_status_check;
ALTER TABLE platform_posts ADD CONSTRAINT platform_posts_status_check
    CHECK (status IN ('pending','posted','simulated','failed','skipped'));

COMMIT;