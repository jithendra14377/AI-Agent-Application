-- schema_009: admin message on approve/revoke + real social sign-in (OAuth) storage
BEGIN;

ALTER TABLE content_jobs ADD COLUMN IF NOT EXISTS admin_note TEXT;

ALTER TABLE platform_connections ADD COLUMN IF NOT EXISTS external_id VARCHAR(120);
ALTER TABLE platform_connections ADD COLUMN IF NOT EXISTS refresh_enc TEXT;
ALTER TABLE platform_connections ADD COLUMN IF NOT EXISTS expires_at  TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS oauth_states (
    state      VARCHAR(80) PRIMARY KEY,
    user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform   VARCHAR(20) NOT NULL,
    verifier   VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;