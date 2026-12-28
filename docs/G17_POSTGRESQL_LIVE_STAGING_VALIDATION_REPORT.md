# G.17 PostgreSQL live staging validation

**Status — BLOCKED / REQUIRES APPROVAL.** The installation gate was not met.
No PostgreSQL server was connected to, provisioned or installed. No migration,
synthetic transfer, application integration or restore was performed.

## Baseline

- Branch `main`, HEAD `52719a471e58fb7945824fbb3d9688e2d727708d`.
- Successful Git status reported 320 entries with all untracked files expanded.
  Existing changes include `prisma/schema.prisma` and the latest SQLite
  migration. The PostgreSQL candidate and staging guides are untracked.
- Node.js 24.19.0, Prisma CLI and Client 5.22.0.
- Canonical `prisma/dev.db` size 1,662,976 bytes. Initial SHA-256
  `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`.
  The file was read through a read-only stream for hashing, without a database connection.
- Candidate SHA-256 values at the gate

| File | SHA-256 |
| --- | --- |
| prisma/postgres/schema.prisma | DF0AF821002DFED704EB46A22A1A5A8924F3BBE705CB23229F1065481586F9AA |
| prisma/postgres/triggers.sql | 352E412B55CE3F9BD2E8F9347F8AE2AC7326BE7AC7CD6C9F677D2EBFAC798C0B |
| prisma/postgres/migrations/migration_lock.toml | 1DB17A8D051AA136110736752C5E1F8B7ED92B6EA8E803112FBBE2497047C210 |
| prisma/postgres/migrations/0001_baseline/migration.sql | 56A0E256F509E80D96B5B22FC9ABB144A6124BD6E1A2FE9460CC6D77744094CA |
| prisma/postgres/migrations/0002_custom_invariants/migration.sql | 8FBAFE662B5C5F3BA0E9A0543F21698BF250C1B925E899F2FC2350D8BCA88444 |
| scripts/prepare_postgres_staging.mjs | 58C06495482998DD47D0C926E83B5F03203387D4766E60AC442EFB965D88A028 |

## Installation gate

No `psql`, `pg_isready`, `pg_dump` or `pg_restore` was found on PATH.
No PostgreSQL Windows service, standard installation directory or registry
installation entry was found. No staging URL was found in the process
environment or as a key in the project environment file. Values were not printed.
This does not rule out an installation in a nonstandard location.

Local PostgreSQL 16 appears feasible for a small synthetic rehearsal.
The machine reported 15.8 GiB total RAM and 5.6 GiB free at inspection;
free disk was 21.2 GiB on C: and 6.7 GiB on G:. As a planning estimate,
reserve 1–2 GiB RAM and at least 2–4 GiB disk for binaries, staging, WAL and
one restore copy. Actual requirements depend on workload and backup retention.
Windows service installation normally requires administrator approval.
Use the [official PostgreSQL Windows download page](https://www.postgresql.org/download/windows/)
for the supported installer. Installation remains subject to explicit approval.

## Gate results

| Check | Status |
| --- | --- |
| Git, file fingerprints, installed versions and tool discovery | PASS |
| PostgreSQL 16 server identity | BLOCKED |
| Migration execution and catalog verification | NOT TESTED |
| Constraints, triggers, concurrency and application tests | NOT TESTED |
| Synthetic transfer and reconciliation | NOT TESTED |
| PostgreSQL backup and restore | NOT TESTED |
| PostgreSQL assertion count | 0 |

The detailed live candidate audit and remaining acceptance gates await an
authorized server. Existing offline validation cannot establish live behavior.
The SQLite application remains configured as before.

## Rollback and next action

No database changes were made, so no database rollback is required. Once
authorized, use a dedicated PostgreSQL 16 staging database and a separate empty
restore target, following the [acceptance plan](POSTGRESQL_MIGRATION_ACCEPTANCE_PLAN.md).
Do not use the canonical SQLite database as a migration source. Do not
automatically drop or overwrite any existing database.
