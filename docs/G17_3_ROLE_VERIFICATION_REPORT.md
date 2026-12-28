# G.17.3 — Role verification

**PARTIALLY VERIFIED — staging privileges pass; database isolation needs review.**
Only read-only SQL transactions were run. No migration or backup was performed.

| Check | Status | Observation |
| --- | --- | --- |
| Local endpoint and target | PASS | PostgreSQL 16.16, 127.0.0.1:5432, `campusos_g17_staging`, listen addresses localhost. |
| Role attributes | PASS | Both roles can login; superuser, CREATEDB, CREATEROLE, REPLICATION and BYPASSRLS false. INHERIT true, no explicit role memberships returned. |
| Staging CONNECT | PASS | Both roles have CONNECT; neither has database CREATE. Both have TEMP through effective privileges. |
| Public schema | PASS | Owner `pg_database_owner`. Both have USAGE; only migrator has CREATE. |
| Default privileges | PASS | No explicit rows in staging `pg_default_acl`. Built-in defaults still apply. |
| Other databases | FAIL for strict isolation | Both roles have effective CONNECT to `postgres` and `template1` in addition to staging. TEMP is effective on postgres, not template1. These are effective privileges, including PUBLIC grants. |
| Other schemas | PARTIALLY VERIFIED | In template1, both roles have USAGE and no CREATE on public. The postgres schema check did not return a result. |
| Staging emptiness | PASS | Zero user relations, tables and `_prisma_migrations` entries. |
| Application configuration | PASS for this task | No application or configuration files changed; the main Prisma schema still uses SQLite and `src/lib/db.ts` imports the existing client. |

## Protection

Initial canonical SQLite SHA-256
`031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`.
Git remained on main at `52719a471e58fb7945824fbb3d9688e2d727708d`.
Existing uncommitted work was preserved. Passwords were entered directly in
interactive psql and were not collected.

## Next gate

The migrator has the intended staging schema creation privilege. The app role
has no staging schema CREATE and has no tables to access yet. Future table and
sequence grants should be scoped to required application operations after
objects exist. Do not grant blanket privileges on audit records.

If strict database isolation is required, review PUBLIC CONNECT and TEMP
grants and the postgres schema privileges before proceeding. PostgreSQL roles
are cluster-wide; removing a direct grant alone does not remove privileges
inherited from PUBLIC. Changing shared database privileges can affect other
users and requires separate approval. No grants or revocations were made.

The empty staging backup and migration rehearsal remain **NOT RUN**. Proceed
only after accepting or resolving the cross-database access finding and
completing the outstanding schema check.
