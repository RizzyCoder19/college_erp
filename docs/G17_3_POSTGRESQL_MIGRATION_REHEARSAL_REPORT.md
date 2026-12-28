# G.17.3 — PostgreSQL migration rehearsal

**Status — BLOCKED / awaiting interactive role setup.** No migration was run.
The candidate was reviewed offline. Structural validation requires an
authenticated migration session and has not been performed.

## Baseline

- Git: `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`.
- Initial Git status: 322 entries with untracked files expanded, including the
  G.17.2 verification report.
- Canonical SQLite SHA-256:
  `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`.
- PostgreSQL service `postgresql-x64-16` running on `127.0.0.1:5432`.
  G.17.2 verified the empty staging database and PostgreSQL 16.16. Its current
  authenticated state must be rechecked before migration.

## Candidate review

The PostgreSQL schema uses `STAGING_DATABASE_URL` and a separate client output.
The lock specifies PostgreSQL. `node scripts/prepare_postgres_staging.mjs --check`
passed. The script's check mode compares generated artifacts using an offline
datamodel diff; it does not apply SQL.

| Expected object | Candidate count | Actual staging count |
| --- | ---: | --- |
| Tables / primary keys | 65 / 65 | NOT TESTED |
| Foreign keys | 149 | NOT TESTED |
| Baseline indexes | 216 | NOT TESTED |
| Custom indexes | 7 | NOT TESTED |
| Additional CHECK constraints | 4 | NOT TESTED |
| Triggers / trigger functions | 14 / 2 | NOT TESTED |

Execution order is `0001_baseline` followed by `0002_custom_invariants`.
The first creates tables, indexes and foreign keys. The second adds partial
uniqueness, assessment checks, historical lookup indexes and defaults, and
audit/locked-decision triggers. Its `DROP TRIGGER IF EXISTS` statements target
the named candidate triggers only. No table drops, data deletion, data imports
or extension installation were found. UUID and updatedAt values supplied by
Prisma may differ from direct SQL defaults. The migration role needs schema
creation and ownership of its objects; no extension or superuser privilege is
expected. Live SQL compatibility remains unverified.

## Candidate checksums

| File | SHA-256 |
| --- | --- |
| schema.prisma | DF0AF821002DFED704EB46A22A1A5A8924F3BBE705CB23229F1065481586F9AA |
| triggers.sql | 352E412B55CE3F9BD2E8F9347F8AE2AC7326BE7AC7CD6C9F677D2EBFAC798C0B |
| migrations/migration_lock.toml | 1DB17A8D051AA136110736752C5E1F8B7ED92B6EA8E803112FBBE2497047C210 |
| migrations/0001_baseline/migration.sql | 56A0E256F509E80D96B5B22FC9ABB144A6124BD6E1A2FE9460CC6D77744094CA |
| migrations/0002_custom_invariants/migration.sql | 8FBAFE662B5C5F3BA0E9A0543F21698BF250C1B925E899F2FC2350D8BCA88444 |

## Interactive role preparation

`scripts/g17_3_prepare_staging_roles.sql` checks the local server, database,
administrator and absence of user relations and existing named roles before
creating two non-superuser roles in a transaction. It prompts for passwords
through psql. The migrator receives CREATE and USAGE on the staging public
schema; the application role receives USAGE. Table and sequence grants must be
reviewed after migration. PostgreSQL's default PUBLIC privileges also apply;
review other databases' access policies before eventual application use.

Run from a private interactive PowerShell terminal after reviewing the script.
The first password prompt authenticates the administrator. The next two set
the role passwords. Do not put passwords in commands or files.

```powershell
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -X -W -h 127.0.0.1 -p 5432 -U postgres -d campusos_g17_staging -v ON_ERROR_STOP=1 -f "G:\rpihm-campusos\scripts\g17_3_prepare_staging_roles.sql"
```

The script has been prepared but not executed. If it fails, preserve the
error and review the state before retrying. No password is captured here.
Migration also requires an approved secure way to supply the migrator
connection to Prisma. Do not use the application `DATABASE_URL` or store
credentials in the repository.

## Remaining gates

1. Verify role attributes and privileges and recheck staging emptiness.
2. Back up the empty staging database to a restricted location.
3. Run Prisma `migrate deploy --schema prisma/postgres/schema.prisma` with
   `STAGING_DATABASE_URL` securely supplied for the migrator and exact local
   staging target. Capture output and exit status. No migration command ran
   during this review.
4. Inspect catalogs for tables, columns, defaults, foreign keys, indexes,
   checks, triggers and migration history. Runtime constraint tests belong to
   the separately authorized G.17.4 phase.

No synthetic records or application connections were made. No PostgreSQL
schema or migration files were changed.
