# CampusOS PostgreSQL staging setup

## Status and boundaries

G.16 prepares an offline candidate under `prisma/postgres/`. No PostgreSQL
server has been provisioned or tested. The application still uses the SQLite
client and configuration. Keep `prisma/dev.db` protected. Do not run migrations,
seeds or application startup against it. This guide requires separate approval
before installation, provisioning, data transfer or execution.

## Choose an environment

| | Local PostgreSQL 16 | Managed free tier, e.g. Neon |
| --- | --- | --- |
| Cost | No service usage charge on an existing machine; hardware, power and maintenance still apply. | A free tier may suffice for synthetic tests. Quotas, regions and terms can change. Confirm billing limits and disable paid upgrades before provisioning. |
| Resources | An existing 64-bit machine with spare RAM and disk. Size disk for database, WAL and backups; check available capacity first. | No local server hardware. Network access, provider quotas and regional availability matter. Verify PostgreSQL version availability. |
| Setup | With approval, install the official PostgreSQL 16 distribution, create a dedicated local service/database and restrict listening to loopback. | With approval, create an isolated project and database in an approved region. Confirm current free-tier terms and network/TLS settings first. |
| Security | Dedicated non-superuser application role, separate migration role, strong credentials, restricted local access and protected backups. | Dedicated least-privilege roles, TLS, restricted access where available, secret storage and provider access review. Use synthetic data only until approved. |
| Maintenance | Owner manages patches, service health, backups and restore drills. | Provider manages infrastructure; the team still owns roles, backups, retention, restore drills and quota monitoring. |

Prefer local PostgreSQL 16 when an authorized machine is available. See the
[PostgreSQL support policy](https://www.postgresql.org/support/versioning/) and
[current managed pricing](https://neon.com/pricing/). No cloud account or
billable resource is authorized by this guide.

## Offline preparation

From the repository root, using the existing installed Prisma 5.22.0 CLI:

```powershell
node scripts/prepare_postgres_staging.mjs --check
```

This checks the candidate against the current SQLite datamodel and the custom
SQL source. It uses an offline datamodel diff with a dummy URL. Prisma may
read the existing environment file automatically. It does not apply SQL.
Use `--write` only after reviewing source changes. It regenerates the four
candidate outputs under `prisma/postgres/`, including the schema and migration
lock. It does not generate a client or alter the SQLite migration history.

## After explicit authorization

1. Confirm the server version, dedicated database name, connection permissions,
   backup destination and owner. Use a distinct empty staging database. Keep
   secrets in the process environment or approved secret store, never in Git,
   logs or `.env`. Set `STAGING_DATABASE_URL` for the approved process only.
2. Confirm the target is the approved staging server and database using a
   read-only connection. Do not substitute the application's `DATABASE_URL`.
3. Review the [acceptance plan](POSTGRESQL_MIGRATION_ACCEPTANCE_PLAN.md).
   Only after approval, apply the candidate migration chain using
   `node node_modules/prisma/build/index.js migrate deploy --schema prisma/postgres/schema.prisma`.
   Generate the separate client with the same schema only after confirming its
   output path. Neither command has been run in G.16.
4. Use synthetic data and a separately approved staging application build.
   The current application imports the SQLite client. Do not redirect it by
   changing the URL alone. Port 3000 is the only approved application port.
5. Verify migration status, reconciliation, authorization, concurrency and
   backup restoration before any integration decision. Clear process-level
   secrets when finished. Production access and cutover require separate approval.
