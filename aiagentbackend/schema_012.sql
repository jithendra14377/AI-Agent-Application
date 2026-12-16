-- schema_012: everything the new admin screens and the new user screens need.
-- Plans & subscriptions, payments, user status and role labels, API usage, AI model switches,
-- workflow templates, announcements, support tickets, password reset, audit IP/status, moderation flags.
-- Run once after schema_011. Safe to run again.
BEGIN;
 
-- ---------- 1. Users: status, role label, last active ----------
ALTER TABLE users ADD COLUMN IF NOT EXISTS status VARCHAR(12) NOT NULL DEFAULT 'active';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_status_check;
ALTER TABLE users ADD CONSTRAINT users_status_check CHECK (status IN ('active','pending','suspended','inactive'));
UPDATE users SET status = CASE WHEN is_active THEN 'active' ELSE 'inactive' END
 WHERE status = 'active' AND NOT is_active;
ALTER TABLE users ADD COLUMN IF NOT EXISTS team_role VARCHAR(12) NOT NULL DEFAULT 'editor';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_team_role_check;
ALTER TABLE users ADD CONSTRAINT users_team_role_check CHECK (team_role IN ('viewer','editor','manager','admin'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
 
-- ---------- 2. Plans ----------
CREATE TABLE IF NOT EXISTS plans (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name         VARCHAR(40)  NOT NULL UNIQUE,          -- the same text as users.plan, e.g. 'Pro Plan'
    tagline      VARCHAR(120) NOT NULL DEFAULT '',
    price_month  NUMERIC(12,2) NOT NULL DEFAULT 0,
    price_year   NUMERIC(12,2) NOT NULL DEFAULT 0,
    currency     VARCHAR(3)   NOT NULL DEFAULT 'INR',
    features     TEXT[]       NOT NULL DEFAULT '{}',
    limits       JSONB        NOT NULL DEFAULT '{}'::jsonb,  -- ai_content, video, social_accounts, workflows, storage_gb, api_requests, team_members (-1 = unlimited)
    is_popular   BOOLEAN      NOT NULL DEFAULT FALSE,
    is_active    BOOLEAN      NOT NULL DEFAULT TRUE,
    sort_order   INT          NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
 
INSERT INTO plans (name, tagline, price_month, price_year, features, limits, is_popular, sort_order) VALUES
 ('Free Plan', 'For individuals getting started', 0, 0,
  ARRAY['Up to 5 social accounts','50 AI content generations / mo','10 video generations / mo','Basic workflows (3)','Community support'],
  '{"social_accounts":5,"ai_content":50,"video":10,"workflows":3,"storage_gb":1,"api_requests":50000,"team_members":1}', FALSE, 1),
 ('Pro Plan', 'For creators & professionals', 499, 4990,
  ARRAY['Up to 15 social accounts','1,000 AI content generations / mo','100 video generations / mo','Advanced workflows (unlimited)','Analytics & reports','Priority support'],
  '{"social_accounts":15,"ai_content":1000,"video":100,"workflows":-1,"storage_gb":10,"api_requests":1000000,"team_members":1}', TRUE, 2),
 ('Business Plan', 'For teams & growing brands', 1499, 14990,
  ARRAY['Up to 50 social accounts','5,000 AI content generations / mo','500 video generations / mo','Team collaboration (up to 10 users)','Advanced analytics & export','Integration & API access'],
  '{"social_accounts":50,"ai_content":5000,"video":500,"workflows":-1,"storage_gb":100,"api_requests":10000000,"team_members":10}', FALSE, 3),
 ('Enterprise Plan', 'For organizations & agencies', 4999, 49990,
  ARRAY['Unlimited social accounts','Unlimited AI content generations','Unlimited video generations','Team & role management','Dedicated account manager','SLA & priority support'],
  '{"social_accounts":-1,"ai_content":-1,"video":-1,"workflows":-1,"storage_gb":5000,"api_requests":50000000,"team_members":-1}', FALSE, 4)
ON CONFLICT (name) DO NOTHING;
 
-- ---------- 3. Subscriptions and payments ----------
CREATE TABLE IF NOT EXISTS subscriptions (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id         BIGINT NOT NULL REFERENCES plans(id),
    billing         VARCHAR(10) NOT NULL DEFAULT 'monthly' CHECK (billing IN ('monthly','yearly')),
    amount          NUMERIC(12,2) NOT NULL DEFAULT 0,
    status          VARCHAR(12) NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled','expired')),
    started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    next_billing_at TIMESTAMPTZ,
    ended_at        TIMESTAMPTZ,
    created_by_admin BIGINT REFERENCES superadmins(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_subs_user ON subscriptions (user_id, status);
 
CREATE TABLE IF NOT EXISTS payments (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         BIGINT REFERENCES users(id) ON DELETE SET NULL,
    subscription_id BIGINT REFERENCES subscriptions(id) ON DELETE SET NULL,
    kind            VARCHAR(12) NOT NULL DEFAULT 'subscription' CHECK (kind IN ('subscription','refund','other')),
    description     VARCHAR(200) NOT NULL DEFAULT '',
    amount          NUMERIC(12,2) NOT NULL,              -- refunds are negative
    method          VARCHAR(30) NOT NULL DEFAULT 'manual',
    status          VARCHAR(12) NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','failed','refunded')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by_admin BIGINT REFERENCES superadmins(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_time ON payments (created_at DESC);
 
-- ---------- 4. API requests per user per day (counted by the backend) ----------
CREATE TABLE IF NOT EXISTS api_usage (
    day      DATE   NOT NULL,
    user_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    requests INT    NOT NULL DEFAULT 0,
    PRIMARY KEY (day, user_id)
);
 
-- ---------- 5. AI model switches set by the admin ----------
CREATE TABLE IF NOT EXISTS ai_model_settings (
    model_id      VARCHAR(160) PRIMARY KEY,        -- the id the app already uses, e.g. '1:gemini-2.5-flash' or 'cloudflare:flux-1-schnell'
    enabled       BOOLEAN NOT NULL DEFAULT TRUE,
    monthly_quota INT,                             -- empty = no limit
    cost_per_1k   NUMERIC(12,4),                   -- your own estimate, shown on the screen
    notes         TEXT NOT NULL DEFAULT '',
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
 
-- ---------- 6. Workflow templates ----------
CREATE TABLE IF NOT EXISTS workflow_templates (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    description     VARCHAR(300) NOT NULL DEFAULT '',
    category        VARCHAR(30)  NOT NULL DEFAULT 'content',   -- content, social, video, automation, analytics, other
    platforms       TEXT[]       NOT NULL DEFAULT '{}',
    steps           TEXT[]       NOT NULL DEFAULT ARRAY['Input','AI Generate','Schedule','Publish'],
    content_type    VARCHAR(30)  NOT NULL DEFAULT 'auto',
    post_format     VARCHAR(20)  NOT NULL DEFAULT 'post',
    prompt_template TEXT         NOT NULL DEFAULT '',
    tags            TEXT[]       NOT NULL DEFAULT '{}',
    status          VARCHAR(10)  NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
    is_popular      BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by_admin BIGINT REFERENCES superadmins(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
INSERT INTO workflow_templates (name, description, category, platforms, steps, post_format, prompt_template, tags, is_popular)
SELECT * FROM (VALUES
 ('AI Social Media Campaign', 'Generate content, visuals and schedule across platforms.', 'content',
   ARRAY['instagram','facebook','youtube','linkedin','x'], ARRAY['Input','AI Generate','Schedule','Publish'], 'post',
   'Create a social media campaign post about: ', ARRAY['Content','Automation'], TRUE),
 ('Weekly Content Planner', 'Plan a week of AI-powered posts with captions & visuals.', 'content',
   ARRAY['instagram','facebook','youtube','linkedin'], ARRAY['Input','AI Generate','Schedule'], 'carousel',
   'Plan this week''s post about: ', ARRAY['Planning','Content'], FALSE),
 ('AI Video Reel Creation', 'Generate short-form videos from your ideas or blog.', 'video',
   ARRAY['instagram','youtube','tiktok'], ARRAY['Input','AI Generate','Publish'], 'reel',
   'Make a 15 second reel about: ', ARRAY['Video','AI Generation'], FALSE),
 ('Auto Publish Workflow', 'Create, approve and publish (with scheduling).', 'automation',
   ARRAY['instagram','facebook','linkedin','x'], ARRAY['Input','AI Generate','Approve','Publish'], 'post',
   'Write a post about: ', ARRAY['Automation','Publishing'], FALSE),
 ('Product Promotion', 'Create product posts, reels and ad creatives.', 'social',
   ARRAY['instagram','facebook','youtube'], ARRAY['Input','AI Generate','Publish'], 'image',
   'Promote this product: ', ARRAY['Marketing','E-commerce'], FALSE),
 ('Blog to Social Posts', 'Convert a blog or article into multiple social posts.', 'social',
   ARRAY['linkedin','x'], ARRAY['Input','AI Generate','Publish'], 'post',
   'Turn this article into social posts: ', ARRAY['Repurpose','Content'], FALSE),
 ('Trending Topics Generator', 'Generate ready-to-post content on a trending topic.', 'content',
   ARRAY['instagram','facebook','tiktok'], ARRAY['Input','AI Generate','Publish'], 'post',
   'Write a trending post about: ', ARRAY['Trends','AI Content'], FALSE),
 ('Event & Festival Posts', 'Create event, festival and special day content.', 'content',
   ARRAY['instagram','facebook','youtube','linkedin'], ARRAY['Input','AI Generate','Schedule','Publish'], 'image',
   'Create a festival greeting post for: ', ARRAY['Seasonal','Content'], FALSE)
) AS t(name, description, category, platforms, steps, post_format, prompt_template, tags, is_popular)
WHERE NOT EXISTS (SELECT 1 FROM workflow_templates);
 
ALTER TABLE content_jobs ADD COLUMN IF NOT EXISTS template_id BIGINT REFERENCES workflow_templates(id) ON DELETE SET NULL;
 
-- ---------- 7. Moderation flags on content ----------
ALTER TABLE content_jobs ADD COLUMN IF NOT EXISTS flagged     BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE content_jobs ADD COLUMN IF NOT EXISTS flag_reason TEXT;
 
-- ---------- 8. Announcements ----------
CREATE TABLE IF NOT EXISTS announcements (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title         VARCHAR(120) NOT NULL,
    message       VARCHAR(500) NOT NULL,
    type          VARCHAR(20)  NOT NULL DEFAULT 'general'
        CHECK (type IN ('general','feature','promotion','maintenance','update','event','policy')),
    audience      TEXT[]       NOT NULL DEFAULT ARRAY['all'],   -- 'all' or plan names
    status        VARCHAR(10)  NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','published')),
    publish_at    TIMESTAMPTZ,
    expires_at    TIMESTAMPTZ,
    send_in_app   BOOLEAN NOT NULL DEFAULT TRUE,
    send_email    BOOLEAN NOT NULL DEFAULT FALSE,
    notified_at   TIMESTAMPTZ,
    created_by_admin BIGINT REFERENCES superadmins(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS announcement_views (
    announcement_id BIGINT NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seen_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    dismissed_at    TIMESTAMPTZ,
    PRIMARY KEY (announcement_id, user_id)
);
 
-- ---------- 9. Support tickets ----------
CREATE TABLE IF NOT EXISTS support_tickets (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id           BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject           VARCHAR(160) NOT NULL,
    category          VARCHAR(30)  NOT NULL DEFAULT 'general',
    priority          VARCHAR(10)  NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
    status            VARCHAR(12)  NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','closed')),
    assigned_admin_id BIGINT REFERENCES superadmins(id) ON DELETE SET NULL,
    rating            SMALLINT CHECK (rating BETWEEN 1 AND 5),
    first_response_at TIMESTAMPTZ,
    resolved_at       TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON support_tickets (status, created_at DESC);
CREATE TABLE IF NOT EXISTS ticket_messages (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ticket_id   BIGINT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    author_kind VARCHAR(5) NOT NULL CHECK (author_kind IN ('user','admin')),
    author_id   BIGINT NOT NULL,
    body        TEXT NOT NULL,
    internal    BOOLEAN NOT NULL DEFAULT FALSE,     -- internal notes are only seen by admins
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ticket_msgs ON ticket_messages (ticket_id, created_at);
 
-- ---------- 10. Forgot password ----------
CREATE TABLE IF NOT EXISTS password_resets (
    token_hash   VARCHAR(64) PRIMARY KEY,           -- sha256 of the token; the token itself is only in the email
    account_kind VARCHAR(5)  NOT NULL CHECK (account_kind IN ('user','admin')),
    account_id   BIGINT      NOT NULL,
    expires_at   TIMESTAMPTZ NOT NULL,
    used_at      TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
 
-- ---------- 11. Audit log: IP address and result ----------
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS ip     VARCHAR(64);
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS status VARCHAR(10) NOT NULL DEFAULT 'success';
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_log (created_at DESC);
 
COMMIT;
 
SELECT 'schema_012 done' AS result;
 