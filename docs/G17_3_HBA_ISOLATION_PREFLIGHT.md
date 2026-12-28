# G.17.3 — Role-specific HBA isolation preflight

**PASS — read-only inspection. BLOCKED — enforcement pending authorization.**
The proposed rules below have not been installed or tested. No configuration,
role, database or application changes were made.

## Observed configuration

An interactive read-only SQL transaction confirmed PostgreSQL 16.16 at
`127.0.0.1:5432`, `listen_addresses = localhost`, and an empty
`unix_socket_directories` setting. The active paths reported by PostgreSQL are

- HBA — `C:/Program Files/PostgreSQL/16/data/pg_hba.conf`
- Main configuration — `C:/Program Files/PostgreSQL/16/data/postgresql.conf`
- Data — `C:/Program Files/PostgreSQL/16/data`

The active HBA file had 122 lines, six non-comment entries and no include
directives. All parsed rules came from this file. Its SHA-256 was
`EF22BB9557EB84F3DBEDBB3219120EE95028FC7ADA5F1D2FCC16D7F05D41EABF`.
The server reported zero parsing errors. Authentication options and secrets
were excluded from query output.

| Order | File line | Type | Database | User | Address | Method |
| --- | ---: | --- | --- | --- | --- | --- |
| 1 | 113 | local | all | all | — | scram-sha-256 |
| 2 | 115 | host | all | all | 127.0.0.1/32 | scram-sha-256 |
| 3 | 117 | host | all | all | ::1/128 | scram-sha-256 |
| 4 | 120 | local | replication | all | — | scram-sha-256 |
| 5 | 121 | host | replication | all | 127.0.0.1/32 | scram-sha-256 |
| 6 | 122 | host | replication | all | ::1/128 | scram-sha-256 |

The broad `all` user rules match both CampusOS roles. The first matching
rule determines authentication. Local socket rules are present, although this
Windows server reports no Unix socket directories. Physical replication uses
the separate `replication` database token.

## Proposed exact change

After separate approval and an administrator backup, insert the following
block **before** the first existing active rule. Preserve all existing rules
below it. The allow rules use the observed SCRAM method. The broad rejection
rules also cover non-loopback addresses if listening settings later change.

```conf
# CampusOS staging roles — allow only the staging database on loopback
local   campusos_g17_staging  campusos_g17_migrator,campusos_g17_app  scram-sha-256
host    campusos_g17_staging  campusos_g17_migrator,campusos_g17_app  127.0.0.1/32  scram-sha-256
host    campusos_g17_staging  campusos_g17_migrator,campusos_g17_app  ::1/128       scram-sha-256
# Reject all other connections for these roles
local   all          campusos_g17_migrator,campusos_g17_app  reject
local   replication  campusos_g17_migrator,campusos_g17_app  reject
host    all          campusos_g17_migrator,campusos_g17_app  0.0.0.0/0  reject
host    all          campusos_g17_migrator,campusos_g17_app  ::/0       reject
host    replication  campusos_g17_migrator,campusos_g17_app  0.0.0.0/0  reject
host    replication  campusos_g17_migrator,campusos_g17_app  ::/0       reject
```

The allow entries must precede the reject entries. Other usernames continue
to match the existing rules, including the administrator. The proposed
rules affect new connections for the two named roles. They do not terminate
existing sessions or change database ACLs. Physical replication is explicitly
rejected; neither role was observed to have REPLICATION. Logical replication
connections specify a database and are covered by the database rules.

## Risks, verification and reversal

- An ordering or syntax error can block staging access. A broad mistake can
  disrupt administrator access. Keep an existing administrator session and
  a protected copy of the original file available during an approved change.
- Confirm the complete parsed rule order and zero errors before reload.
  After an approved reload, use private interactive authentication to test
  each role against staging over IPv4 and IPv6 where listening is available.
  Test rejection for postgres and template1 and verify administrator access.
  Record only outcomes and error categories. Socket paths need testing only
  if supported and enabled. A connection refusal on an unbound IPv6 address
  does not prove HBA rejection.
- Reversal requires restoring the protected original HBA file and reloading
  under separate authorization. Existing sessions remain active until closed.
- HBA controls connection admission, and PUBLIC database privileges remain
  unchanged. This proposal preserves unrelated users' rules and does not
  guarantee isolation against administrators or already-open sessions.

## Decision

**PASS** for configuration discovery and parsing. **BLOCKED** for enforcement
until an owner authorizes the edit and reload and the connection tests pass.
The proposal has not been applied or validated by a server reload.
No configuration files, roles, databases or privileges were changed.
