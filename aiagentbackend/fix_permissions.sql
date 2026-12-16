-- Gives your app's database login access to every table, including the new ones from schema_012.sql.
-- Run it as postgres, on the SAME database your .env DATABASE_URL uses:
--   psql -U postgres -d <your database> -f fix_permissions.sql
-- It grants to every login user (except postgres) that can connect to this database. It deletes nothing.
DO $$
DECLARE r record; n int := 0;
BEGIN
  FOR r IN
    SELECT rolname FROM pg_roles
     WHERE rolcanlogin AND rolname <> 'postgres' AND rolname NOT LIKE 'pg\_%'
       AND has_database_privilege(rolname, current_database(), 'CONNECT')
  LOOP
    EXECUTE format('GRANT USAGE ON SCHEMA public TO %I', r.rolname);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE, REFERENCES ON ALL TABLES IN SCHEMA public TO %I', r.rolname);
    EXECUTE format('GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO %I', r.rolname);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', r.rolname);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO %I', r.rolname);
    RAISE NOTICE 'Access given to database user: %', r.rolname;
    n := n + 1;
  END LOOP;
  IF n = 0 THEN
    RAISE NOTICE 'No other login user found. If your .env connects as postgres, this error should not happen: check that you ran schema_012.sql on the database named in .env.';
  END IF;
END $$;
-- Shows the result: every row should say true.
SELECT r.rolname AS app_user, t AS new_table, has_table_privilege(r.rolname, t, 'SELECT') AS can_read
  FROM pg_roles r, unnest(ARRAY['plans','subscriptions','payments','api_usage','announcements','support_tickets']) t
 WHERE r.rolcanlogin AND r.rolname <> 'postgres' AND r.rolname NOT LIKE 'pg\_%'
   AND has_database_privilege(r.rolname, current_database(), 'CONNECT');
 