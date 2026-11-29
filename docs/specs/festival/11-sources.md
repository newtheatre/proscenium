# Sources

Read on 23 November 2026. Repository files are on branch `next` of newtheatre/proscenium at commit cf7907e1.

## Plans and briefs

- [Proscenium: the plan beyond what is built](https://claude.ai/artifact/Ncea8wJY5z2sdaA89cigQk): Overview (third round of specifications) and Festivals tabs
- [Proscenium for the Warwick Student Arts Festival: fit assessment](https://claude.ai/artifact/3LEwnRDQCmcTC2JK4MZzfB)
- [Shared photo gallery: plan](https://claude.ai/artifact/QM96amyE6f6Ad1WukX6yRX): Festivals section, the split of festival media needs
- Third round brief, `/mnt/project-files/third-round-specs/brief.md`, and Reports' `reports-measure-contract.md` beside it

## Specifications in the repository

- `docs/specs/foundations/02-formats.md` and its sub-tabs (manifest, settings, abilities, data classes); `06-interface-to-other-modules.md` (index of id prefixes)
- `docs/specs/front-of-house/` parts 2, 5 and 6 (the model for tone, the Tonight board, the shift calendar feed)
- `docs/specs/core-domain-and-public-site/` parts 5, 6 and 7 (public pages, C-44, programme abilities)
- `docs/specs/box-office-payments-ledger/06-screens.md` (the door) and `08-stories.md`
- `docs/specs/identity/07-settings-and-abilities.md` (the fifteen preset roles)

## Built code read

- `layers/core/server/db/domain.ts`: seasons, productions, credits, venues, spaces, closures, performances (states draft, scheduled, cancelled, completed)
- `layers/core/module.ts`, `layers/core/module/domain.ts`, `layers/core/module/points.ts`: core's events and points
- `layers/core/server/services.ts`: `bookingActions`, `publicSeason`, `capacityOf`, `operatingDayOf`
- `layers/core/server/contributions/core.erasure-handler/credits.ts`: a credit keeps its printed name on erasure
- `layers/public-site/module.ts` and its pages (`/seasons/<slug>`, `/shows/<slug>`, `/whats-on`)
- `layers/front-of-house/server/calendar.ts`: the token feed pattern My plan's feed follows
- Every `defineTable` id prefix in `layers/`, checked against `fvl`, `fft`, `exh`, `exw`, `fdn`

## Agreed with other third-round threads

| Thread | Agreed |
| --- | --- |
| Programme planning (1) | It owns the call, board, clashes and publishing; announces `programme-planning.plan.published`; declares `programme-planning.board-days`, which Festival contributes to |
| Companies (3) | It owns the performer view (FE-08 moves there); declares `companies.engagement-panel`; contributes `companies.calls` to `festival.sheet-section` |
| Festival-ready changes (15) | `core_performances.shape` timed or drop-in (C-62); collections (C-60); `lineUpsFor` (C-61); `core.public-wording` (C-67); `public-site.production-section` (C-69); Box office's `headcountFor` and taps (BO-73) and its contributions to `festival.headcount`, `festival.told-elsewhere` and `festival.sheet-section` (BO-74); Front of house's crew section (FH-52) |
| Reports (12) | Figures through core's `core.measure`, read with `readMeasure`; ready-made reports through `reports.report` |

**Added 23 November 2026, afternoon.** Matt's comment on question 1 asked for a festival-first site after the structure of wsaf.org.uk (`/` the current edition; `/events` by day with List and Timeline views and filters for category, venue, drop-in only, duration, time range and search; `/events/<id>`; `/venues` and `/venues/<slug>`; Perform, Crew, FAQ, History, Press; past editions on yearly subdomains; free and drop-in in 2026, two festivals a year planned). That became option D: the setting `festival.site.shape`, TT-10 to TT-13, screens P8 to P12, FE-35 to FE-38. The public-site points it needs were sent to Festival-ready changes and the reserved prefixes `/events` and `/venues` to Integration.
