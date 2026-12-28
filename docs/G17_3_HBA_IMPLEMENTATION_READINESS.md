# G.17.3 — HBA implementation readiness

**PASS** for the read-only configuration review and documented grammar.
**BLOCKED** for implementation pending explicit authorization. Runtime parsing
and role-specific connection tests have not been performed.

## Current configuration

PostgreSQL 16.16 reports `C:/Program Files/PostgreSQL/16/data/pg_hba.conf` as
the active HBA file. Its full 122 lines were reread. There are no include
directives; the six active entries below match the server's parsed view.
The file SHA-256 was
`EF22BB9557EB84F3DBEDBB3219120EE95028FC7ADA5F1D2FCC16D7F05D41EABF`.
The server reported zero parsing errors.

| Order | Line | Type | Database | User | Address | Method |
| --- | ---: | --- | --- | --- | --- | --- |
| 1 | 113 | local | all | all | — | scram-sha-256 |
| 2 | 115 | host | all | all | 127.0.0.1/32 | scram-sha-256 |
| 3 | 117 | host | all | all | ::1/128 | scram-sha-256 |
| 4 | 120 | local | replication | all | — | scram-sha-256 |
| 5 | 121 | host | replication | all | 127.0.0.1/32 | scram-sha-256 |
| 6 | 122 | host | replication | all | ::1/128 | scram-sha-256 |

The server reports `listen_addresses = localhost` and an empty
`unix_socket_directories`. The Windows listener listing showed 127.0.0.1:5432.
Both `pg_isready` and direct TCP connection checks succeeded on 127.0.0.1
and ::1. IPv6 readiness was observed, but authenticated IPv6 access was not
tested. Recheck the listener before testing IPv6 authentication. Unix socket
rules are prospective on this Windows installation.

## Proposed rules

Insert this block before the first existing active rule, leaving the original
rules unchanged. PostgreSQL 16 accepts comma-separated exact user names,
CIDR addresses and the `reject` method. This is a static grammar review
against the [PostgreSQL 16 HBA reference](https://www.postgresql.org/docs/16/auth-pg-hba-conf.html);
the proposed file has not been parsed by the server.

```conf
# CampusOS staging-only access
local   campusos_g17_staging  campusos_g17_migrator,campusos_g17_app  scram-sha-256
host    campusos_g17_staging  campusos_g17_migrator,campusos_g17_app  127.0.0.1/32  scram-sha-256
host    campusos_g17_staging  campusos_g17_migrator,campusos_g17_app  ::1/128       scram-sha-256
local   all          campusos_g17_migrator,campusos_g17_app  reject
local   replication  campusos_g17_migrator,campusos_g17_app  reject
host    all          campusos_g17_migrator,campusos_g17_app  0.0.0.0/0  reject
host    all          campusos_g17_migrator,campusos_g17_app  ::/0       reject
host    replication  campusos_g17_migrator,campusos_g17_app  0.0.0.0/0  reject
host    replication  campusos_g17_migrator,campusos_g17_app  ::/0       reject
```

The first three entries allow staging on loopback before the rejection
entries. The `all` database token excludes physical replication, which has
separate rejection entries. TCP `host` matches encrypted and unencrypted
connections. The exact user names exclude `postgres` and other roles.
The final TCP rejects cover future non-loopback attempts as well.

The two roles had no active sessions in the observed server snapshot, no
replication or superuser attributes, and no database ownership. Repository
references found the role setup script. These observations cannot establish
that no external application or scheduled job uses these roles elsewhere.
Confirm the intended use with the local administrator before applying.

## Authorization and validation sequence

1. Obtain explicit approval for a protected backup and HBA edit. Record the
   original SHA-256 and ACLs; preserve a working administrator session.
   Store the original in an administrator-restricted location.
2. Insert the reviewed block before the first active rule while preserving
   encoding and file permissions. On Windows HBA edits apply to subsequent
   new connections immediately. No reload is needed. The edit itself is the
   activation boundary, so parsing cannot safely be deferred until after it.
3. Use the existing administrator session to inspect `pg_hba_file_rules`
   ordered by `rule_number`, checking zero errors and the exact ordering.
   This view parses the current files. Do not expose authentication options.
   On a failure, restore the original immediately.
4. Open a fresh administrator connection. With private interactive password
   entry, connect each named role to staging over 127.0.0.1, then attempt
   postgres and template1. Require an explicit HBA rejection for the latter
   two. Repeat over ::1 only when listening. Connection refusal and bad
   password errors do not establish HBA rejection. Test unrelated user access
   where an authorized test identity is available.
5. If verification fails, restore the exact original file and its ACLs,
   verify its checksum and recheck administrator access. Windows applies the
   restored file to new connections. Record outcomes without credentials.

## Risks and recommendation

Existing sessions are not terminated. A malformed edit or ordering error can
deny new connections. An administrator should retain a recovery session and
protected original file. Unrelated user names continue to match existing
rules. The proposed rules restrict new connections for the named roles,
including any legitimate cross-database work they might already perform.

**PASS** for static syntax, ordering and observed coverage.
**BLOCKED** for implementation until approval covers the backup, file edit,
immediate activation on Windows, validation and restoration if needed.
No configuration edits, backups, reloads, privilege changes or migrations
were performed.
