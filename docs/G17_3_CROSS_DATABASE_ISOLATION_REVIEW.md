# G.17.3 — Cross-database isolation review

**FAIL for strict staging-only connection isolation.** The staging schema
privileges match the intended design. PostgreSQL currently permits both roles
to connect to two other databases through PUBLIC. No privileges were changed.

## Observed privilege sources

Read-only catalog transactions on PostgreSQL 16.16 at 127.0.0.1:5432 returned
`listen_addresses = localhost`. Both roles are login roles with INHERIT true,
no explicit role memberships, and no superuser, CREATEDB, CREATEROLE, REPLICATION
or BYPASSRLS attributes. Neither has database CREATE.

| Database | ACL source | Effective CONNECT / TEMP for both roles |
| --- | --- | --- |
| campusos_g17_staging | Stored PUBLIC CONNECT and TEMP; explicit CONNECT to each role | Yes / Yes |
| postgres | NULL database ACL, built-in database defaults grant PUBLIC CONNECT and TEMP | Yes / Yes |
| template1 | Stored ACL grants PUBLIC CONNECT only | Yes / No |

The direct staging CONNECT grants do not cancel PUBLIC privileges elsewhere.
No direct database grants to either role were found on postgres or template1.
INHERIT does not itself grant access and no membership rows were returned.

## Schema and object inspection

| Database | Schema | Owner | App USAGE / CREATE | Migrator USAGE / CREATE |
| --- | --- | --- | --- | --- |
| postgres | public | pg_database_owner | Yes / No | Yes / No |
| template1 | public | pg_database_owner | Yes / No | Yes / No |
| campusos_g17_staging | public | pg_database_owner | Yes / No | Yes / Yes |

The only PUBLIC schema grant found was USAGE. The staging schema also has
explicit USAGE for app and USAGE/CREATE for migrator. The other two databases
had no direct schema grants to these roles. The catalog queries found no
non-system tables, views, foreign tables, sequences or routines in the three
databases and no direct relation or routine grants to either role. Thus there
were no user objects on which to exercise access. This does not imply that
future objects are inaccessible. System catalog functions and default
PUBLIC privileges remain available as PostgreSQL permits. Schema USAGE alone
does not grant table SELECT. No data queries against application tables ran.

## Isolation options for separate approval

| Option | Changes and impact | Reversal |
| --- | --- | --- |
| Keep current ACLs | Staging schema creation is scoped, but other database connections and PUBLIC privileges remain. Suitable only if strict connection isolation is waived for this local cluster. | No change. |
| Role-specific host authentication rules | An administrator could add ordered `pg_hba.conf` reject rules for these two roles to all other databases, while retaining approved authentication for staging on both loopback address families. Verify all applicable local/host paths and rule order. This affects these roles only; a bad rule can block their staging access. | Restore the reviewed previous rules and reload configuration. Separate authorization required. |
| Database ACL policy | Revoke PUBLIC CONNECT on each non-staging database, explicitly grant CONNECT to every legitimate user, and review TEMP separately. Directly revoking privileges from these roles cannot override PUBLIC. Changes on shared databases affect other users and maintenance; template1 changes can influence future databases. Inventory users and dependencies first. | Restore prior ACLs and grants from a recorded baseline. Requires administrator approval. |
| Separate local cluster | Isolate staging roles in a dedicated cluster with its own authentication policy and port. Requires installation/configuration approval and additional maintenance. | Retire only the approved separate instance after reviewing its data. |

Recommend role-specific authentication rules if strict connection isolation is
required, following an administrator review of existing rules and local
maintenance needs. This can avoid changing privileges for unrelated users.
Validate both allowed staging and denied non-staging connections after any
separately authorized change. The current ACLs alone cannot deny individual
roles privileges granted to PUBLIC. No rule changes were made here.

## Decision

**PASS** for observed staging role attributes and schema privileges.
**FAIL** for strict staging-only CONNECT under current configuration.
**BLOCKED** for a migration gate that requires strict isolation until the
owner approves an isolation approach and its verification. No backups,
migrations, grants or configuration changes were performed.
