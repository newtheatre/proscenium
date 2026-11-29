# 12. Build notes

What the build has settled that the parts above leave open, slice by slice.

## The gate: festivals, days and columns

- **Where it lives.** `layers/festival`. The server is `server/festivals.ts` (reads, FS-1, the details), `server/layout.ts` (days and columns) and `server/states.ts` (FS-2 to FS-5); the routes are under `/api/festival/festivals`. Abilities and settings are declared as the code that needs them lands: so far `festival.festival.manage`, `festival.timetable.preview` and `festival.settings.manage`, and the three wording settings. Part 6 stays the full list.
- **C2 is the festival's own page.** A season has no record page to carry a Festival tab (seasons are kept on Admin, Core, Seasons), so C1 is `/console/festival` and C2 is `/console/festival/<id>`, a record page of type `festival.festival` whose parent is the season. "Make a festival" on C1 is the switch that creates the row. Switching it off again is "Not a festival after all" in the page's menu, `DELETE /api/festival/festivals/<id>`: only for a draft never announced, and it removes the days and columns with it. Without it a season once made a festival could never be deleted, because the row's reference keeps the season.
- **FS-1.** The insert carries `NOT EXISTS` on the season, and the unique index on `season_id` stays the last word. An archived season is refused.
- **FS-2 and the programme's publishing.** `programme-planning.plan.published` is not built yet, so a festival opening "when the programme is published" is announced by hand until it is; the Opening section says so. Opening at a set time is the task `festival.open-timetables`, every five minutes, which announces each due draft once (the update is conditional on `draft`). `announced_at` is set once, by `coalesce`, and never cleared, so withdrawing and announcing again keeps the first time.
- **FS-3.** "Begun" is the first festival day's operating day at or before today's, so withdrawing is refused from 04:00 on the first day. The statement carries the same test.
- **FS-4 and FS-5.** By hand, archiving needs the festival over; the season's archiving (`core.season.archived`) archives it from any state. Bringing an archived festival back announces it again and is refused while the season is archived, on the statement as well.
- **FS-6.** Days are saved as a whole set (`PUT .../days`): the rows not sent go, the rest are one `insertSet`. A grid foot at or before the grid's top is after midnight (stored past 1,440 minutes, up to the 04:00 rollover), and reads as the clock does. The health checks `festival.days-outside-season` and `festival.no-columns` are in.
- **FE-12.** Columns are saved as a whole set in the order sent (`sort` 0 upward). The list shows saved columns first, then any space with a performance in the season that has no column yet. A colour is a hex code; a marker colour below 3:1 against the white page is flagged on the column after saving ("hard to see"), rather than refused.
- **TT-9.** Festival contributes `core.public-wording` for a season with an announced or archived festival: production, productions and season, from the row or the settings. The contract now takes `terms(seasonId)` and a word given as written (see spec 15's build notes, C-67). Staff screens keep the platform's words.
- **Tests.** `layers/festival/tests/integration/festivals.test.ts` (FS-1 to FS-6, FE-01, FE-12, FE-13, TT-9) and `layers/festival/tests/unit/timing.test.ts` (running and over, grid bounds, season dates).

## The public timetable

- **Where it lives.** `server/timetable.ts`, the public routes under `/api/festival/public/<slug>` (the home, `day/<date>` and `now`), and the pages `/festival/<slug>`, `/festival/<slug>/<date>` and `/festival/<slug>/now`. A festival is found by its season's slug.
- **TT-1.** A draft festival answers not found unless the reader holds `festival.timetable.preview`; then each page carries the "Not public yet" banner. A day outside the season is never shown, and a date that is not one of the festival's days answers not found.
- **TT-2.** Listed productions that are published (or cancelled, for their cancelled performances), on the festival's operating days. Performances that are scheduled or completed always show; cancelled ones only while `public-site.listing.cancelled-visible` is on.
- **TT-3.** A performance sits in its space's column when that column is shown, otherwise under "Other venues", which is always last. The grid is a minute to a pixel from the day's grid top to its foot; overlapping timed blocks in one column share it in lanes, and drop-in performances are bands behind them.
- **TT-4.** The grid places each performance by its minutes from the operating day's midnight (past 1,440 after midnight); times read as the clock does.
- **TT-5.** Now and next is worked out on the server at the theatre's clock, using `festival.timetable.next-window` (one hour by default, from 15 minutes to 3 hours), and the page reads it again every minute. The home shows it while the festival runs, and its "See the timetable" button opens today, or the first day still to come.
- **FE-02.** A list below the large breakpoint and a grid above it; `?view=list` or `?view=grid` forces either, so a view can be shared. Day buttons link each day.
- **TT-8.** The theatre's zone is named once at the top of each page when the browser's differs.
- **Still to come.** Filters (TT-6), how to get in (TT-7), the map on the home, the `/seasons/<slug>` redirect (FE-11), and the front page and addresses for the festival shape (TT-10 to TT-13).
- **Tests.** `layers/festival/tests/integration/timetable.test.ts` (TT-1, TT-2, TT-3, TT-5) and `layers/festival/tests/unit/timetable.test.ts` (now and next, the opening day, lanes).
