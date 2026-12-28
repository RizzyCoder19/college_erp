-- Run interactively as the local postgres administrator against the staging DB.
-- psql's password prompts keep passwords out of this file and command history.
\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
  IF current_database() <> 'campusos_g17_staging'
     OR host(inet_server_addr()) <> '127.0.0.1'
     OR inet_server_port() <> 5432
     OR current_setting('server_version_num')::integer / 10000 <> 16
     OR current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Unexpected staging server, database or administrator';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN
      ('campusos_g17_migrator', 'campusos_g17_app')) THEN
    RAISE EXCEPTION 'A requested role already exists; review it before proceeding';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND n.nspname NOT LIKE 'pg_%'
  ) THEN
    RAISE EXCEPTION 'Staging contains user relations; review before proceeding';
  END IF;
END $$;
CREATE ROLE campusos_g17_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE campusos_g17_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
\password campusos_g17_migrator
\password campusos_g17_app
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE campusos_g17_staging TO campusos_g17_migrator, campusos_g17_app;
GRANT USAGE, CREATE ON SCHEMA public TO campusos_g17_migrator;
GRANT USAGE ON SCHEMA public TO campusos_g17_app;
COMMIT;
SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls
FROM pg_roles WHERE rolname IN ('campusos_g17_migrator', 'campusos_g17_app')
ORDER BY rolname;
