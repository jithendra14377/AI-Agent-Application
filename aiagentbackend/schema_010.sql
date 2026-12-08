-- -- schema_010: remove legacy singular superadmin architecture.
-- -- Preserve the active plural superadmins architecture.

-- BEGIN;

-- -- Safety check: stop if legacy references contain data.
-- DO $$
-- BEGIN
--     IF EXISTS (SELECT 1 FROM public.superadmin) THEN
--         RAISE EXCEPTION 'Legacy superadmin table contains data. Migration stopped.';
--     END IF;

--     IF EXISTS (
--         SELECT 1 FROM public.content_jobs
--         WHERE approved_by_superadmin IS NOT NULL
--     ) THEN
--         RAISE EXCEPTION 'Legacy content approval references exist. Migration stopped.';
--     END IF;

--     IF EXISTS (
--         SELECT 1 FROM public.audit_log
--         WHERE actor_superadmin_id IS NOT NULL
--     ) THEN
--         RAISE EXCEPTION 'Legacy audit references exist. Migration stopped.';
--     END IF;

--     IF EXISTS (
--         SELECT 1 FROM public.workspace_settings
--         WHERE updated_by_superadmin IS NOT NULL
--     ) THEN
--         RAISE EXCEPTION 'Legacy workspace references exist. Migration stopped.';
--     END IF;
-- END $$;

-- -- Remove every foreign key referencing the old singular table.
-- DO $$
-- DECLARE
--     r RECORD;
-- BEGIN
--     FOR r IN
--         SELECT conrelid::regclass AS table_name, conname
--         FROM pg_constraint
--         WHERE contype = 'f'
--           AND confrelid = 'public.superadmin'::regclass
--     LOOP
--         EXECUTE format(
--             'ALTER TABLE %s DROP CONSTRAINT %I',
--             r.table_name,
--             r.conname
--         );
--     END LOOP;
-- END $$;

-- -- Remove legacy columns.
-- ALTER TABLE public.content_jobs
--     DROP COLUMN IF EXISTS approved_by_superadmin;

-- ALTER TABLE public.audit_log
--     DROP COLUMN IF EXISTS actor_superadmin_id;

-- ALTER TABLE public.workspace_settings
--     DROP COLUMN IF EXISTS updated_by_superadmin;

-- -- Remove the obsolete singular table.
-- DROP TABLE IF EXISTS public.superadmin;

-- COMMIT;

-- -- Verify the new architecture remains available.
-- SELECT id, name, email, is_active
-- FROM public.superadmins
-- ORDER BY id;


-- schema_010: separate image and video model choice, the user's own prompt and the chosen format
ALTER TABLE content_jobs ADD COLUMN IF NOT EXISTS image_model VARCHAR(60) NOT NULL DEFAULT 'auto';
ALTER TABLE content_jobs ADD COLUMN IF NOT EXISTS video_model VARCHAR(60) NOT NULL DEFAULT 'auto';
ALTER TABLE content_jobs ADD COLUMN IF NOT EXISTS user_prompt TEXT;
ALTER TABLE content_jobs ADD COLUMN IF NOT EXISTS post_format VARCHAR(20);