-- schema_011: businesses (brands) per client, many accounts per platform, posting per account
-- Run once. Safe to run again.
BEGIN;
 
-- 1. A client's businesses, e.g. "Sri Homes" (real estate), "Amma's Kitchen" (food), "Bright Academy" (education)
CREATE TABLE IF NOT EXISTS brands (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        VARCHAR(80) NOT NULL,
    category    VARCHAR(30) NOT NULL DEFAULT 'other',   -- a content type key: real_estate, food, education ...
    keywords    TEXT NOT NULL DEFAULT '',                -- extra words that point to this business, comma separated
    is_default  BOOLEAN NOT NULL DEFAULT FALSE,          -- used when the agent can't tell which business a post is for
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS brands_user_name_uq ON brands (user_id, LOWER(name));
 
-- 2. Each connected account belongs to one business (empty = not linked to a business yet)
ALTER TABLE platform_connections ADD COLUMN IF NOT EXISTS brand_id BIGINT REFERENCES brands(id) ON DELETE SET NULL;
-- Old rows made before the real sign-in have no external_id: give them one so they stay unique
UPDATE platform_connections SET external_id = 'test:' || id WHERE external_id IS NULL OR external_id = '';
ALTER TABLE platform_connections ALTER COLUMN external_id SET NOT NULL;
-- Allow several accounts per platform (3 Instagram, 3 Facebook ...), but never the same account twice
ALTER TABLE platform_connections DROP CONSTRAINT IF EXISTS platform_connections_user_id_platform_key;
CREATE UNIQUE INDEX IF NOT EXISTS platform_connections_account_uq ON platform_connections (user_id, platform, external_id);
-- Remembers which business the user was adding an account for when they pressed Connect
ALTER TABLE oauth_states ADD COLUMN IF NOT EXISTS brand_id BIGINT;
 
-- 3. Which businesses a post goes to, and who decided it
ALTER TABLE content_jobs ADD COLUMN IF NOT EXISTS brand_ids BIGINT[] NOT NULL DEFAULT '{}';
ALTER TABLE content_jobs ADD COLUMN IF NOT EXISTS brand_source VARCHAR(10) NOT NULL DEFAULT 'auto';  -- auto | user | admin
ALTER TABLE content_jobs ADD COLUMN IF NOT EXISTS brand_reason TEXT;
 
-- 4. One result row per ACCOUNT (before: one per platform)
ALTER TABLE platform_posts ADD COLUMN IF NOT EXISTS connection_id BIGINT;
ALTER TABLE platform_posts ADD COLUMN IF NOT EXISTS account_name VARCHAR(120);
ALTER TABLE platform_posts ADD COLUMN IF NOT EXISTS brand_name VARCHAR(80);
ALTER TABLE platform_posts ADD COLUMN IF NOT EXISTS target VARCHAR(60) NOT NULL DEFAULT '';
ALTER TABLE platform_posts DROP CONSTRAINT IF EXISTS platform_posts_job_id_platform_key;
CREATE UNIQUE INDEX IF NOT EXISTS platform_posts_target_uq ON platform_posts (job_id, platform, target);
 
COMMIT;
 
SELECT 'schema_011 done' AS result;
 

-- INSERT INTO brands (user_id, name, category, keywords, is_default)
-- SELECT id, 'Academic', 'education', 'course, admission, batch, students', TRUE
-- FROM users WHERE email = 'your-login-email@example.com';

-- UPDATE platform_connections c SET brand_id = b.id
-- FROM brands b JOIN users u ON u.id = b.user_id
-- WHERE u.email = 'your-login-email@example.com' AND b.name = 'Academic'
--   AND c.user_id = u.id AND c.brand_id IS NULL;

-- SELECT c.platform, c.account_name, b.name AS business
-- FROM platform_connections c LEFT JOIN brands b ON b.id = c.brand_id ORDER BY c.platform;