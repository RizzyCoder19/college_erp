# G.17.2 — Staging database verification

## Scope

Read-only verification of the locally created `campusos_g17_staging` database.
No migrations, data imports or application connections are authorized.

## Baseline

- Git: `main` at `52719a471e58fb7945824fbb3d9688e2d727708d`.
- Initial working-tree status: 321 entries including individual untracked files.
- Canonical SQLite SHA-256: `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`.
- Windows service `postgresql-x64-16` running, listening on `127.0.0.1:5432`.

## Candidate audit

The separate schema uses the PostgreSQL provider, `STAGING_DATABASE_URL` and
a separate generated client output. The migration lock specifies PostgreSQL.
The baseline and custom invariant migrations match offline generation
(`node scripts/prepare_postgres_staging.mjs --check` passed). The custom SQL
includes nullable teaching-assignment uniqueness, current-year and notice-root
uniqueness, assessment checks, audit and locked-decision triggers, and retained
lookup indexes and defaults. The earlier historical comparison covered 65 tables
and 149 foreign keys. Runtime execution and trigger behavior remain untested.

## SQL verification

The operator authenticated directly in the interactive SQL Shell. Read-only
transactions returned PostgreSQL 16.16 at `127.0.0.1:5432`, with
`listen_addresses = localhost`. The connection to `campusos_g17_staging`
succeeded. No password was collected by the verification process.

| Check | Observed result |
| --- | --- |
| Owner | `postgres` |
| Encoding | UTF8 |
| Collation / ctype | `English_India.1252` |
| Connections allowed | Yes |
| Connection limit | -1 |
| Current role can connect | Yes |
| Application tables | 0 |
| Other user relations | 0 |

The relation count covers user tables, partitioned tables, views, materialized
views, foreign tables and sequences outside system schemas. It does not assert
that every possible database object is absent.

## Final safety checks

Canonical SQLite SHA-256 matched the baseline. No schema migration, table
creation, import, application connection or configuration change was performed.
The only repository change for this verification was this report.

## Next phase

Authorize a separate candidate migration rehearsal on this empty staging
database, using a dedicated migration role and a non-superuser application
role. Verify catalog structure and constraints before loading synthetic
fixtures. PostgreSQL runtime compatibility and application integration remain
unverified.
