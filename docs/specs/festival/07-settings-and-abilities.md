# 6. Settings and abilities

Festival declares twelve settings and nine abilities, and adds no preset role. A festival's own choices (days, columns, wording, opening) are columns on its row and live on its Festival tab, not settings: settings are site-wide (Foundations, question 1), and a theatre may run two festivals with different words.

## Settings

Groups `wording`, `timetable`, `plan`, `sheet` and `control`. All take the default place, console, on the module's generated page `/console/festival/settings`, one section per group; none is advanced. Changed by holders of `festival.settings.manage`. Durations are entered with the kit's DurationInput and stored as seconds. The two retention settings are `onChange: 'confirm'`, because shortening one deletes rows at the next run.

| Key | Kind | Default | Limits | Audience | Quotable | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| `festival.wording.event` | text | event | 1 to 30 | public | No | The public word for a production in a festival season, when the festival sets none |
| `festival.wording.events` | text | events | 1 to 30 | public | No | Its plural |
| `festival.wording.festival` | text | festival | 1 to 30 | public | No | The public word for the season |
| `festival.timetable.next-window` | duration | 1 hour | 15 minutes to 3 hours | public | Yes | How far ahead "next" looks (TT-5) |
| `festival.plan.travel-time` | duration | 10 minutes | 0 to 1 hour | public | Yes | Time needed between two venues before My plan warns (PL-3); a festival may set its own |
| `festival.plan.max-entries` | integer | 200 | 20 to 1,000 | staff | No | Stars per person per festival (PL-4). An abuse guard |
| `festival.plan.notify` | boolean | true |  | public | No | Tell planners when a starred event moves or is cancelled (PL-5) |
| `festival.plan.keep-for` | duration | 90 days | 7 days to 2 years | public | Yes | How long plans are kept after a festival's last day (PL-8); quoted in the privacy notice |
| `festival.sheet.notes-keep-for` | duration | 1 year | 30 days to 7 years | staff | No | How long day notes are kept after the festival |
| `festival.control.warn-at` | integer | 90 | 50 to 100, a percentage | staff | No | Inside-now share of capacity at which a tile turns amber (AT-1) |
| `festival.control.refresh` | duration | 30 seconds | 10 seconds to 5 minutes | staff | No | How often control and Live sheets read again (AT-4) |

The twelfth, in group `site`, shapes the whole public site (question 1, option D; TT-10 to TT-13). It shows in its own section at the top of the settings page, is `onChange: 'confirm'`, and the confirmation names the front page the public will see.

| Key | Kind | Default | Limits | Audience | Quotable | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| `festival.site.shape` | choice, a dropdown: "A theatre with seasons" (`theatre`) or "A festival site" (`festival`) | `theatre` | the two choices | staff | No | Whether `/` and the menu belong to the theatre or to the current festival; `festival` adds `/events` and `/venues` |

The defaults are provisional, as every operational number is until the workshops confirm it.

## Abilities

| Ability | Acts on | Risk | Owner | Implies | Purpose | Suggested holders |
| --- | --- | --- | --- | --- | --- | --- |
| `festival.festival.manage` | `core.season` | normal | ignored | timetable.preview | Make a season a festival; days, columns, wording, opening, information, map; announce, withdraw, archive. Also held by programmer | `administrator`, `communications-officer` |
| `festival.timetable.preview` | `core.season` | normal | ignored |  | See the timetable before it is public | `front-of-house-manager`, `technical-manager`, `committee-member`; fact `core.production-team` for the season's productions |
| `festival.work.manage` | `core.production` | normal | ignored |  | Add, edit, order, show and withdraw works; print labels and the price list. Also held by programmer | `administrator`; `production-lead` on their own production |
| `festival.work.take-down` | `festival.work` | normal | grants |  | Hide a work's image or withdraw the work (WK-8) | The linked artist, by owner grant only |
| `festival.sheet.view` | site | normal | ignored |  | Read venue-day sheets, in the console and Live | `front-of-house-manager`, `technical-manager`, `committee-member`; fact `front-of-house.on-shift` |
| `festival.sheet.note` | site | normal | ignored | sheet.view | Add day notes | `front-of-house-manager`, `technical-manager`; fact `front-of-house.leading-shift` |
| `festival.control.view` | site | normal | ignored | sheet.view | Open festival control | `administrator`, `front-of-house-manager`, `technical-manager`; fact `front-of-house.leading-shift` |
| `festival.attendance.view` | site | normal | ignored |  | Attendance page and its download; also held by programmer. `audit: 'read'` on the download | `administrator`, `committee-member`, `front-of-house-manager`, `finance-officer` |
| `festival.settings.manage` | site | privileged | ignored |  | Change the settings above | `administrator` |

Notes:

- **Starring needs no ability.** A signed-in person stars with `signed-in`; a visitor stars on the device.
- **Contributed sheet sections carry their own abilities.** Holding `festival.sheet.view` shows the sheet; each section shows only to holders of its contributor's ability (for example `companies.contact.view-details` for a day-of phone number).
- **Facts from Front of house are soft.** With Front of house off, the facts have no holders and the presets carry the abilities alone.
- **No refusals are declared.** The rules in part 3 are guards in the services.

## Preset roles this module maps onto

| Preset key | Scope | Abilities from this module |
| --- | --- | --- |
| `administrator` | site | festival.manage, work.manage, control.view, attendance.view, settings.manage |
| `communications-officer` | site | festival.manage |
| `front-of-house-manager` | site | timetable.preview, sheet.note, control.view, attendance.view |
| `technical-manager` | site | timetable.preview, sheet.note, control.view |
| `committee-member` | site | timetable.preview, sheet.view, attendance.view |
| `finance-officer` | site | attendance.view |
| `production-lead` | one production | work.manage |
| programmer (Identity's sixteenth preset, Matt's decision of 23 November 2026) | one season or site | festival.manage (with timetable.preview), work.manage, attendance.view: a festival director needs this one role |
