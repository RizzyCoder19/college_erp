# G.17.3 — Controlled HBA isolation implementation

**PASS — required connection and parsing checks passed.** The approved
role-specific rules are active. No rollback was required.

## Protected backup

- Original file — `C:\Program Files\PostgreSQL\16\data\pg_hba.conf`
- Backup — `C:\ProgramData\CampusOS-HBA-Recovery\20261227-160926-2320571\pg_hba.conf.original`
- Original and backup SHA-256 — `EF22BB9557EB84F3DBEDBB3219120EE95028FC7ADA5F1D2FCC16D7F05D41EABF`
- Current SHA-256 — `0089B3915CF4E9A4CA61AB9FC15DC1C908428E3739973555D181A1B4CC7309E7`
- Encoding — UTF-8 without BOM, ASCII compatible. Original attributes were
  Archive. Original file ACL and attributes matched after editing.
- Recovery directory ACL grants full control to Administrators and SYSTEM.
  Original file metadata was recorded alongside the backup.

## Change and parsing

The approved nine rules were prepended to the original bytes. Three allow
staging for the two named roles on local sockets and IPv4/IPv6 loopback.
Six reject other database and physical replication connections for those roles.
The original six rules remain unchanged and in their original order.
No reload or restart was performed. Windows applies HBA edits to new
connections immediately.

The already authenticated administrator session read `pg_hba_file_rules`.
All 15 entries appeared in the expected order, with zero non-null parse errors.
The later summary query mislabeled its total row count as `parse_errors`;
the earlier per-rule error flags and explicit error count established zero.

## Fresh connection tests

| Identity | Database | IPv4 | IPv6 |
| --- | --- | --- | --- |
| migrator | staging | PASS | PASS |
| app | staging | PASS | PASS |
| migrator | postgres | HBA REJECT | HBA REJECT |
| migrator | template1 | HBA REJECT | HBA REJECT |
| app | postgres | HBA REJECT | HBA REJECT |
| app | template1 | HBA REJECT | HBA REJECT |
| postgres administrator | postgres | PASS | Not tested |

Successful tests returned the expected current user, database, server address
and port after private interactive authentication. Rejections returned the
explicit HBA rejection error without supplying a password. IPv6 was reachable
and authenticated staging connections succeeded. The administrator is the
unrelated identity verified; other external users were not tested.

## Final integrity

- Service `postgresql-x64-16` running, configured for localhost.
- Staging database still exists. Both role attributes remain non-superuser
  with no CREATEDB, CREATEROLE, REPLICATION or BYPASSRLS.
- Canonical SQLite SHA-256 before and after
  `031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`.
- Git remained on `main` at
  `52719a471e58fb7945824fbb3d9688e2d727708d`, with 328 entries before this
  report. Existing work was preserved.
- No database ACL, role, password, schema, migration or application changes
  were made. No imports, migrations or deployments ran.

## Recovery

The original backup remains available for separately authorized restoration.
An administrator can restore the exact original bytes, verify the original
SHA-256 and ACL/attributes, and test a fresh administrator connection.
Restoration also takes effect immediately for new Windows connections.
Existing sessions are unaffected by HBA changes. No restoration was needed.
