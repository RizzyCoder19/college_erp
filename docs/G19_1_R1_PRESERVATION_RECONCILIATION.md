# G.19.1-R1 — Repository and Database Preservation Reconciliation

**Status: PARTIALLY VERIFIED**  
**Scope:** Read-only reconciliation; no implementation work.

## Current repository baseline

The current read-only checks report:

- Branch: `main`
- HEAD: `52719a471e58fb7945824fbb3d9688e2d727708d`
- `git status --short --untracked-files=all`: 352 entries total
- Tracked changed paths: 90
- Untracked file paths: 262

The full path-level output was inspected. The requested reconciliation report
is the only file created by this G.19.1-R1 task; after its creation, one
additional untracked file is expected in the inventory.

## Historical evidence available

The retained G.18.2-R2 report records 90 tracked changes and 260 untracked
files before its work, then 260 untracked files after three new files were
added. The G.19.1 report records 260 untracked files before its work and 262
after adding its test and report. Those records contain counts, not complete
path-by-path status snapshots.

The G.19.1 report was subsequently revised during the first reconciliation to
state 220 untracked entries. That value came from `git status --short` with
Git's default untracked-directory collapsing. The current paired check
confirms:

| Status form | Tracked changed paths | Untracked entries | Total entries |
| --- | ---: | ---: | ---: |
| `git status --short` (default compact form) | 90 | 220 | 310 |
| `git status --short --untracked-files=all` | 90 | 262 | 352 |

The full form expands untracked directories into their constituent paths.
Every current untracked file path is covered by an entry in the compact form;
the compact output does not indicate missing files. This explains the apparent
reduction from 260 to 220: the values used different Git output granularity.
The current 262 full-path count is consistent with the recorded G.19.1
baseline of 260 plus the two G.19.1 test/report files.

## Missing, moved, ignored, or renamed paths

- **Confirmed missing paths:** None established from available evidence.
- **Confirmed moved or renamed paths:** None established from available
  evidence.
- **Confirmed paths newly ignored:** None established from available evidence.
- **Counting explanation:** Confirmed. Default compact status collapses
  untracked directories; `--untracked-files=all` enumerates the paths inside
  them.

Because the initial G.19.1 path-by-path inventory was not retained, the
current list cannot be compared against that original list. Therefore exact
preservation of every original untracked pathname cannot be proven. The
available counts and current full listing are consistent with preservation,
but they are not a substitute for a saved baseline manifest.

## Canonical SQLite database hash

The established baseline is:

`031AE5B859337E6516EDA39B1A32B8724853DA5F3DDAA2CA41CD26E022589D35`

A fresh hash attempt during this read-only reconciliation was unavailable:
Windows reported that `prisma/dev.db` was being used by another process. No
process was stopped, and no alternate method that could interfere with the
active file was attempted. The G.19.1 report retains a prior successful
post-test hash equal to the baseline, but this R1 task cannot independently
confirm the current hash while the file is held open.

## Preservation result and remaining uncertainty

The 40-entry apparent reduction is accounted for by comparing the initial
file-level count with a later compact Git status count. Current full status
shows 262 untracked paths and 90 tracked changed paths. No specific missing or
relocated path can be identified from retained historical evidence.

Exact preservation of all pre-existing paths remains **PARTIALLY VERIFIED**
because the initial path inventory was not saved. The current database hash is
**NOT VERIFIED in this check** because the file is in use; prior recorded
post-test evidence matched the baseline.

No repository files, database files, Git configuration, environment settings,
or running processes were altered by the investigation. This requested report
is the only new repository artifact.
