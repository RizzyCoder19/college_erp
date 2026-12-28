# G.5.1 Identity & Portrait Experience

The faculty and student directories and dossiers use the shared IdentityPhoto component. Timetable entries and the existing detail panel use the same staff ID mapping. Existing record names and academic information remain the source of identity.

Verified institutional photographs take precedence. A small, explicitly labelled set of licensed stock portraits illustrates G.4 demonstration identities. The stock subjects are not the named individuals. Unmapped identities and failed images fall back to initials. No database identities or schema were changed. See [asset inventory](G5_1_PORTRAIT_ASSET_INVENTORY.md) for sources and restrictions.

The shared component uses compact WebP thumbnails in small views and larger derivatives in profiles, with loading and error fallbacks. The mapping is explicit and stable across reloads. Four faculty and four student identities have illustrative portraits. Other records retain initials pending additional appropriately licensed or verified assets.

## Verification

An isolated runtime was used for browser checks at 1440, 1360, 1024, 768 and 390 pixels. Faculty, student and timetable routes loaded. The browser check detected demo images in the directory views at each width and in the timetable at desktop widths. The mobile timetable did not expose a demo-labelled portrait in the checked view. This check did not establish every filter or profile interaction.

Screenshots are in `docs/evidence/g5_1/`. Browser evidence predates the final deterministic mapping adjustment, so screenshot coverage should be checked again for that mapping.

TypeScript passed with `npx tsc --noEmit --incremental false`. Focused ESLint passed with 0 errors and 14 warnings about existing effects and unused variables.

Protected database SHA-256 values matched the recorded initial values after verification.

| Database | Before and after |
| --- | --- |
| dev.db | BA4FB896D4A624DF683A8AFB6127968E398130685590BF80496EAEEE638FF443 |
| isolated_dev.db | CD094B4C51FED89D0E60549D1DCEC0B8AA7D163B2F1F907B900647DFE49A3658 |
| isolated_test.db | C2EC49F59AF7C9B850C811642BA700CA011877370417219E34E88B4DED098833 |
| g4_1_academic_disposable.db | 7C8FE2165A22C1C5D6D24F376863D4FC46DEEC4E011F7A4E3829C3C4353CBCCB |

The final screenshot refresh did not finish. The saved images show the earlier browser run, including initial fallbacks. Full visual acceptance of the final mapping remains pending.
