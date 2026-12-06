# 12. Build notes

What the build has settled that the parts above leave open, slice by slice.

## The gate: festivals, days and columns

- **Where it lives.** `layers/festival`. The server is `server/festivals.ts` (reads, FS-1, the details), `server/layout.ts` (days and columns) and `server/states.ts` (FS-2 to FS-5); the routes are under `/api/festival/festivals`. Abilities and settings are declared as the code that needs them lands: so far `festival.festival.manage`, `festival.timetable.preview` and `festival.settings.manage`, and the three wording settings. Part 6 stays the full list.
- **C2 is the festival's own page.** A season had no record page to carry a Festival tab when this was built (seasons were kept on Admin, Core, Seasons; they are a console list now), so C1 is `/console/festival` and C2 is `/console/festival/<id>`, a record page of type `festival.festival` whose parent is the season. "Make a festival" on C1 is the switch that creates the row. Switching it off again is "Not a festival after all" in the page's menu, `DELETE /api/festival/festivals/<id>`: only for a draft never announced, and it removes the days and columns with it. Without it a season once made a festival could never be deleted, because the row's reference keeps the season.
- **FS-1.** The insert carries `NOT EXISTS` on the season, and the unique index on `season_id` stays the last word. An archived season is refused.
- **FS-2 and the programme's publishing.** A festival opening "when the programme is published" is announced by the listener `open-with-plan` on `programme-planning.plan.published` for its season, once the season is published and the festival has a day. If the season was still a draft then, the listener `season-published` on `core.season.published` opens it as soon as the season is published, provided a published production in the season has a scheduled date (Festival cannot read the plan, so that date stands for it). A festival with no days stays a draft and is announced by hand. The update is conditional on `draft` and `with-plan`, so a second publish changes nothing. Opening at a set time is the task `festival.open-timetables`, every five minutes, which announces each due draft once (the update is conditional on `draft`). `announced_at` is set once, by `coalesce`, and never cleared, so withdrawing and announcing again keeps the first time.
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

## My plan

- **Where it lives.** `server/plan.ts`, the routes under `/api/festival/plan` (`GET <festival>`, `PUT` and `DELETE <performance>`, `POST <festival>/keep-device`), `app/composables/useFestivalPlan.ts`, the star (`FestivalStar`) on the day list, the grid and the plan, and P5 at `/festival/<slug>/plan`. The settings `festival.plan.travel-time`, `festival.plan.max-entries` and `festival.plan.keep-for` are in.
- **The table.** `festival_plan_entries`, keyed by account and performance. The performance is held without a foreign key, so core can still remove a performance it has just made (the run's undo window); every read joins `core_performances`, and the prune task removes entries whose performance has gone.
- **Merging accounts.** The account column is `alias` rather than a merge handler: every read and write goes through the account scope, so a merged person sees both plans as one, and a performance starred on both accounts counts once. The limit counts rows, so after a merge it may count a performance twice until one is unstarred.
- **PL-1.** A scheduled performance of a published, listed production, not yet ended, in an announced festival. The insert carries the same test, and starring one already starred changes nothing. Unstarring is always allowed. The star shows only where it can be used, and always on a starred event so it can be taken out.
- **PL-2.** Signed out, the plan is the device's (`festival-plan-<festival id>`, declared as `festival.device-plan`) and the first star says so once in a toast. Signed in with a device plan, P5 asks to keep it. Keeping is one `INSERT ... SELECT` from the list that leaves out what cannot be starred or is already there, up to the limit, so running it twice adds nothing. Either answer clears the device copy.
- **PL-3.** `clashesOf` in `shared/plan.ts`, worked out on the page from the festival's travel time (`travel_minutes`, else the setting), which the home now carries as `travelMs`. The page heads the plan "9 events, 2 clashes" and notes each clash under both events.
- **PL-4.** The insert's predicate counts the person's rows for the festival in the same statement; at the limit it refuses `festival.plan-full`, naming the number.
- **PL-7.** `core.calendar-feed` (`festival.plan`) and `core.upcoming` ("In your plan") are contributed. P5 links "Add to calendar" to `/account/calendar` while the calendar feed module is on.
- **PL-8.** Task `festival.prune-plans`, daily at 03:30, deletes a festival's plans once `festival.plan.keep-for` has passed since its last day.
- **A1, every festival (1 December 2026).** `/account/plan` lists each festival the person has starred in (announced or archived), from `GET /api/festival/mine/plans`: its days, how many events, and the next one still to come. Festivals with something still to come come first, soonest first; the rest fold under "Past festivals", latest first. Each opens its own plan (P5). My account shows a "My plan" card and menu entry (`core.account-section` `festival.plans-mine`, counted by `core.count` `festival.plans-mine`) only to someone with a plan.
- **Still to come.** The merge handler, should the double count above matter. Telling planners of changes (PL-5) is built, below.
- **Tests.** `layers/festival/tests/integration/plan.test.ts` (PL-1, PL-2, PL-4, PL-7, PL-8, A1) and `layers/festival/tests/unit/plan.test.ts` (PL-3).

## Filters and how to get in

- **Where it lives.** `shared/filters.ts` (the filters, reading and writing the address, and `matches`), `server/details.ts` (what one day adds for them) and `FestivalFilters` on P2.
- **TT-6.** A search box for titles and public line-ups, where every word must appear, and a Filters sheet for the kinds:
  - Category, collection, venue (the columns) and access, each as a multiple choice.
  - How to get in, timed or drop-in, and length (under half an hour, half an hour to an hour, over an hour), as checkboxes.
  - A time of day.
  Each kind offers only the choices the day has. Any choice within a kind matches; every kind must match. The filters are in the address (`category`, `collection`, `column`, `access`, `in`, `kind`, `length`, `from`, `until`, `q`), so a filtered view can be shared, and they apply to the list and the grid alike. The time of day keeps a timed event that starts within it and a drop-in one open at some point in it; a "until" at or before "from" is after midnight.
- **TT-7.** How to get in comes from core's `bookingActions` and `priceSummaries`, never Box office's tables:
  - No answer: "Just turn up".
  - The theatre's own link: "Book elsewhere".
  - Sold out: "Full".
  - A production whose every open price is nothing: "Free, reserve a place".
  - Otherwise: "Tickets".
  A cancelled event, one past booking or one whose sales have closed says nothing. It shows beside each event on the list.
- **Only for a day.** The day's route reads collections, access, line-ups and booking for the whole day in a few statements. Now and next and My plan do not, so they stay light.
- **Still to come.** The same filters on `/events` with the festival shape (TT-11).
- **Tests.** `layers/festival/tests/unit/filters.test.ts` (matching, lengths, the time of day, search, the address both ways) and the last part of `layers/festival/tests/integration/timetable.test.ts` (what a day says, TT-7).

## Feeds and change notices

FE-17 and FE-19, with PL-5 and PL-9 (29 November 2026).

- **The public feed (PL-9).** `/festival/<slug>.ics` lists every performance on the festival's days inside its season, cancelled ones as cancelled and drop-in ones as free time, while the festival is announced. A draft or archived festival answers not found, so an archived one drops out of calendars (FE-28). Times are written in UTC, so a clock change needs nothing. UIDs carry the site marker (CF3) and differ from the personal feed's, so the two calendars never merge an event.
- **Its address.** A route file at `/festival/[slug].ics` would also answer the festival's pages, so a small server middleware hands `/festival/<slug>.ics` to the API route `/api/festival/public/<slug>/calendar`, which answers at both addresses. The festival home's "Add to my calendar" button links to it.
- **A requirement.** Festival now requires `calendar-feed`, so the support module is on whenever Festival is: the public feed uses its calendar writer, and My plan reaches the personal feed (FE-18) even on a site without Front of house.
- **Telling planners (PL-5).** The three performance events queue `festival.tell-planners` (prompt lane). Each run reads the next 90 planners by account id, drops those any `festival.told-elsewhere` contributor returns (a contributor that throws drops nobody), sends `festival.plan-changed` to the rest and queues the next chunk. The dedupe key holds the performance's time, space and state, so a repeat tells nobody twice and a second change tells everyone again. Nothing is sent for a performance already ended, for a festival not announced, or while `festival.plan.notify` is off; each person can also turn off the topic "Changes to my festival plan".
- **Points.** `festival.told-elsewhere` and `festival.headcount` are declared, with their contracts in `server/points/` and their types exported from `#modules/festival`. Box office answers both in BO-74; `festival.sheet-section` comes with the sheets.
- **Tests.** `layers/festival/tests/integration/notices.test.ts`: the feed across the March clock change, cancelled as cancelled, and not found for a draft; planners told once in chunks of 90; nothing for an ended performance or with the setting off; and which events queue the job. Skipping planners told elsewhere is tested with Box office's contribution (BO-74).

## Venue-day sheets and notes

FE-09 and FE-21, with VD-1 to VD-5, and the sheet halves of FH-52 and BO-74 (29 November 2026).

- **Which sheets (VD-1).** `/console/festival/<id>/sheets` lists each festival day inside the season, and under it each space with a timetable column, or a performance of the season that day. The festival's page links to it for holders of `festival.sheet.view`, and Festivals lists a festival for a holder who may see nothing else of it, opening straight on its sheets. The festival's own page moved to `[id]/index.vue` so the sheets can sit under it.
- **A sheet (VD-2).** `/console/festival/<id>/sheets/<space>/<date>`: the running order (drop-in ones first, as opening hours, then by start; cancelled struck through), with length, public line-up, how to get in and access, read with the timetable's day details.
- **Sections (VD-3).** `festival.sheet-section` is a table, not a component: `{ label, columns, ability, order, rows(spaceId, operatingDay) }` with plain cells, so it prints and a contributor needs no screen code. A section the viewer lacks the ability for is left out; one that throws or takes longer than two seconds shows "Not available just now". Front of house gives "Crew on shift" (confirmed, asked to be released, checked in and worked places, by the shift's space or its performance's, under `front-of-house.shift.view`); Box office gives "Door" (time, event, admitted, walk-ups, inside of capacity, under `box-office.ticket.admit`). Companies gives "Company calls" (time, company, call, the company's primary contact and their day phone, under `companies.engagement.view`; the phone only for holders of `companies.contact.manage`).
- **Printing (VD-4).** Print lays the live sheet out black on white with "Printed at 09:12. The live sheet has any later changes."; nothing is stored.
- **Notes (VD-5).** `festival_day_notes`: added by holders of `festival.sheet.note` (which implies view), newest first, never edited; the box says incidents belong in an incident report. The author is kept as an account and named from it when read, as Front of house's night-report notes are, so erasure needs nothing here; the table is not trigger-append-only because notes are deleted by `festival.prune-notes` (daily 04:25) once `festival.sheet.notes-keep-for` (1 year) has passed since the festival's last day.
- **Presets.** Front of house manager and technical manager get `sheet.note`; committee member gets `sheet.view`. Front of house's on-shift facts are the theatre's to map.
- **Tests.** `layers/festival/tests/integration/sheets.test.ts` (which sheets, running order, sections by ability, the two-second cut, notes and pruning), plus the crew section in `layers/front-of-house/tests/integration/busy.test.ts` and the door section in `layers/box-office/tests/integration/festival-figures.test.ts`.

## Festival control and the Live sheet

FE-22, with AT-1, AT-3 and AT-4, and L2 (29 November 2026).

- **Which festival.** `GET /api/festival/control/current` opens on the announced festival with a day, inside its season, that is today's operating day or still to come, the earliest first; a festival id may be given instead. Once its last day is past it shows "No festival is running".
- **Tiles (AT-1).** `/live/festival` (`festival.control.view`, which implies `sheet.view`) has a tile per shown column, in column order, two across on a phone and five on a laptop: the column's square marker, what is on now (scheduled performances of the season in that space, drop-in ones by their opening hours), inside of capacity, what starts next, and a link to the space's Live sheet. Inside is the sum of `inside` from every `festival.headcount` contributor over what is on now (a contributor that throws adds nothing); capacity is core's `capacityOf`. A tile turns amber at `festival.control.warn-at` (90%) and red at capacity, with a worded badge rather than colour alone.
- **Without counts (AT-3).** With no contributor (Box office off) the screen says "No door counts are being taken" and every tile's inside is empty, never nought.
- **Refresh (AT-4).** Both screens read again every `festival.control.refresh` (30 seconds) and on coming back to the tab; the line under the strip says when the figures were read, and turns to a warning once they are older than twice the refresh.
- **Live sheet (L2).** `/live/festival/<space>` reads `GET /api/festival/live/<space>` (`festival.sheet.view`): the venue-day sheet for the current festival's day, in large type, with what is on now marked and the next start counted down in minutes. Notes are added there as on the console sheet.
- **Presets.** Front of house manager and technical manager now also get `control.view`. The spec's fact `front-of-house.leading-shift` is the theatre's to map, as the sheet facts are.
- **Practice.** Scenarios `festival.control` (start `/live/festival`) and `festival.sheet` (start `/live/festival/{busy}`, task: leave a note). Core's new sample set `core.busy-day` adds a published season of today and tomorrow with something on in five spaces (the theatre's own first, then practice ones at tonight's venue), one of them drop-in; `festival.running` makes it an announced festival with a column per space; Box office's `box-office.door-counts` presses the door counter for what is on now so the tiles show under, amber and red. The failing "Not available just now" section of the spec's scenario is left out: practice data is real data in the store, and nothing branches on practice.
- **Tests.** `layers/festival/tests/unit/control.test.ts` (tile state, staleness, now and next) and `layers/festival/tests/integration/control.test.ts` (tiles, amber and red from door counts, no counts with Box office off, refusal, nothing before a festival, and the Live sheet).

## Attendance

FE-23, with AT-2 and AT-3 (29 November 2026).

- **The page (C6).** `/console/festival/<id>/attendance` (`festival.attendance.view`), linked from the festival's page: totals, then tables by day (every festival day inside the season), space, collection and production, each with tickets scanned (`box-office.admitted`), people counted in (`box-office.headcount-in`) and stars (`festival.stars`). The two door figures sit side by side and are never added together. A collection adds up its productions, so a production in two collections counts in both. A production's name links to its record, which also gives the scrolling page something to reach by keyboard (axe's `scrollable-region-focusable`).
- **Reading (AT-2).** Everything comes through `readMeasure`, scoped to the season, over the festival's first to last day; Festival stores no count. It reads as Festival, so a holder of `festival.attendance.view` needs no Box office report ability: the answers are keys and numbers only.
- **Without counts (AT-3).** With Box office off the door columns are a dash and the page says "No door counts are being taken"; a figure that fails says the door figures are not available just now.
- **Download.** `GET /api/festival/attendance/<id>/download` (export rate limit) gives the tables as CSV, one line per row, with a Breakdown column; each download is audited (`export` on the festival).
- **Figures.** Festival gives `festival.stars` (sum, by performance, production, season, collection, venue, space, day) and `festival.planners` (distinct people with a star, by season, collection and day; a production in two collections counts in both), both under `festival.attendance.view`.
- **Funder return.** `reports.report` `festival.attendance-return` (season scope, by day: counted in, walk-ups, stars) when Reports is on; Festival now `uses` Reports. Reports has no festival area, so it sits under Box office's.
- **Presets.** Front of house manager and committee member get `attendance.view`. The spec's finance officer and programmer presets get it once those presets exist with Festival on.
- **Tests.** `layers/festival/tests/integration/attendance.test.ts`: the tables and totals from door counts and stars, refusal, the CSV and its audit entry, Box office off, and the stars figure.

## The board's days

FE-27 (29 November 2026). Programme planning now declares `programme-planning.board-days` (PP-29), and Festival answers it: a festival season's board offers the festival's days inside the season, with their labels on the tabs, unless the festival is archived; Festival `uses` Programme planning for it. With Festival off the board runs over the plan's own dates again. Tested in `layers/programme-planning/tests/integration/board.test.ts`.

## The season's page

`/seasons/<slug>` goes to the festival's home, `/festival/<slug>`, while the season's festival is announced or archived (a 302 on a first load, a replaced navigation in the browser). A route middleware in Festival's layer asks the public festival home; a draft festival, no festival, or Festival switched off leaves the season's page alone.

## Works

FE-10, FE-24 and FE-25, with WK-1 to WK-9 (29 November 2026).

- **Tables.** `festival_exhibitions` (one per production, made with its first work: when works appear, whether prices show, how enquiries are taken, the order) and `festival_works` (one row per work: fields, sale and price, whether its image may be shown and its credit, state, place). The data model's check constraints hold the bounds and WK-2's price rule.
- **The Works tab (C3).** On the production's page (`?tab=festival.works`, `festival.work.manage`): the works in the exhibition's order, dragged or moved with Move up and Move down; add, edit, show, withdraw, show again, and delete while a draft (WK-5). The exhibition's settings sit in a dialog from the tab. A work's image is added after the work is saved: the file is uploaded to the `festival.work-image` slot, described, checked, then put to use; an undescribed image is refused.
- **States (WK-2 to WK-4).** Draft to shown, shown to withdrawn, withdrawn to shown. A work for sale needs a price before it is shown, and a shown work cannot lose it. A withdrawn work stays on record and off the public page.
- **The public page (P6, P7).** `public-site.production-section` `festival.works` draws the works on the production's page once the production is published, a work is shown and the exhibition's "show works from" time has passed (WK-6). A work opens in a drawer at `?work=<id>`. The image appears only when the artist agreed, with the credit or "© the artist"; a price only when the exhibition shows prices and the work is for sale, "Sold" once sold (WK-7); "Ask about this work" only when enquiries go by email.
- **The artist (FE-24, WK-8, WK-9).** Staff may link a work to the artist's account with a person picker that searches only for this production's works managers (`/api/festival/productions/<id>/people`). A linked artist sees the work under My works (`/account/works`, A2, on My account only while they have one) and may hide its image or withdraw it at once through `festival.work.take-down`, which only the owner grant brings. Staff holding `festival.work.manage` on the production get `festival.work-taken-down` (email and inbox) and the event `festival.work.taken-down` is announced; doing it again changes nothing and tells nobody. A draft cannot be withdrawn, since it was never shown. Erasure clears the link in an erasure handler and keeps the credited name; a person who wants the name gone asks staff to withdraw the work.
- **Prints (FE-25).** `/console/festival/works/<production>/labels` (eight labels to an A4 page) and `/price-list` (by location), both leaving withdrawn works out.
- **Tests.** `layers/festival/tests/integration/works.test.ts`: adding and ordering, the price rule, the state moves and deletion, the exhibition's order and enquiries address, an undescribed image, the public list's reveal, images and prices, and the artist's takedown, its notification and event, and erasure.

## The festival site

FE-35 to FE-38, with TT-10 to TT-13 (29 November 2026).

- **The setting.** `festival.site.shape` (The public site section; "A theatre with seasons" or "A festival site", confirmed on change). Everything below applies only while it is `festival` and a festival exists to show.
- **The current festival (TT-10).** The announced festival running today, else the announced one starting soonest, else the one (announced or archived) whose last day is most recent. Days outside the season are left out, so a festival without days is never current. `GET /api/festival/public/site/current` answers it with the shape.
- **The public site's points.** `public-site.front-page` draws `FestivalSiteFront` at `/`: the current festival's home (P8), its days linked to `/events?day=<date>`. `public-site.menu` leads with Events and Venues and adds "Past festivals" to the footer. `public-site.production-address` moves production pages to `/events/<slug>`, so `/shows/<slug>` and `/whats-on/<slug>` redirect there; switching back sends `/events/<slug>` home again (TT-13), through the public site's own production page. `public-site.venue-section` adds the current festival's events at that venue, by day, to `/venues/<slug>` (P12).
- **Events (P9).** `/events` is the current festival's timetable one day at a time, `?day=<date>`, opening on today while it runs; the festival's home and day pages are drawn by the same components (`FestivalHome`, `FestivalDay`) as `/festival/<slug>`. On a theatre site `/events` goes to the current festival's `/festival/<slug>` (TT-13).
- **Past festivals (FE-38).** The footer links `/festival`, which lists every festival that is over or archived, newest first; each keeps its `/festival/<slug>` for good.
- **FE-37's venue list.** The public site gains `public-site.venue-mark`, and `/api/public-site/venues` gives each venue its `marks`. Festival marks each venue with a published, listed event in the current festival, "In <festival>", under the same condition as the venue section (the site is a festival site and a festival exists to show), in one statement for the whole list.
- **The confirmation (TT-13).** Changing the shape asks again, and the confirmation names the front page the public will see: the theatre's own, or the current festival's home by name (or the theatre's own until a festival has days to show). The words come from `GET /api/festival/site/shape-notes` (`festival.settings.manage`), through the kit's new `confirmNotes` on a confirmed choice setting.
- **Tests.** `layers/festival/tests/integration/site.test.ts`: the current festival's three cases and past festivals' order; the front page, menu, footer, production address and venue section appearing and going with the shape.

## Festival information on an engagement

FE-26 (29 November 2026). Companies now declares `companies.engagement-panel` and Festival answers it with `festival.information`, so Festival `uses` Companies. An engagement whose season (its production's, else its own) has a festival that is not archived shows a Festival information section: the festival's name (its days since FE-39 are left to the timetable), the act's own performances in order with their spaces (a cancelled one marked), the visitor information, and a link to the public timetable once the festival is announced. It shows on Your engagement for the company's contacts and on the staff engagement page's Overview. Companies checks the viewer before Festival's part is read.

- **The map.** The panel shows the festival map when there is one (below).
- **Tests.** `layers/festival/tests/integration/engagement-panel.test.ts`: slots in order with the cancelled one marked, and the information; nothing on an engagement outside a festival; a stranger refused.

## The festival map (part 3; 30 November 2026)

- **The slot.** `festival.map` holds one public image (PNG, JPEG or WebP, up to `core.files.image-limit`) owned by the festival, uploaded by holders of `festival.festival.manage` on its season. A new map sets the earlier one aside.
- **Putting it up.** The festival page has a Map section: choose an image, describe it (required, as a work's image is), then "Use this map" uploads it, waits for the file check and puts it to use (`PUT /api/festival/festivals/<id>/map` with the file id; `festival.map.undescribed` refuses one with no description). "Take the map down" detaches it (`DELETE`). An archived festival's map cannot change.
- **Where it shows.** On the festival's home page below the visitor information (FE-11), and on a festival act's engagement panel (FE-26), opening full size.

## The whole journey in the browser (1 December 2026)

- **`tests/e2e/festival.spec.ts`.** One festival from start to finish as a festival-first site: the programme imported from a sheet with Venue and Duration columns (C-63), brought onto the board and published (PP-06), the festival announced by FS-2, a visitor reading a day and starring an event (TT-1, PL-1), `/events` and the `/shows` redirect on the festival site (TT-11), twelve people counted in while the doors are open showing on control (AT-1), and the attendance page (C6). Each page is checked with axe. The findings of the walk that wrote it are in the festival end-to-end audit in project files.

## Review corrections (1 December 2026)

- **Works on the console.** Withdrawing a shown work and showing a withdrawn one again offer Undo on
  the toast, since each is the other's way back; a first showing has none (a work never goes back to
  draft, WK-2). Deleting a draft work asks first, naming it, since the work and its image go for good.
- **The takedown notice to staff** says what the artist did in the catalogue's words
  (`festival.notice.took-down.*`) rather than English written into the code.
- **Festival control** logs a door-count contributor that fails (`festival.headcount-failed`); it still
  adds nothing to the tile, as AT-1 says.

## UI and UX pass (5 December 2026)

- **Festival today (console home).** The `core.home-card` `festival.today` shows while an announced festival has today as one of its days (count `festival.running-today`), for holders of `festival.control.view`: the festival's name, Festival control and the day's sheets.
- **Festival list.** A festival on today is first and badged Running; one whose last day has gone is badged Over. The festival's page links to its public timetable (or a preview before it is announced) and, while it runs, to control.
- **Smaller fixes.** The printed labels and price list, and a production's Works tab, no longer fail to load (the page read its helpers after waiting for data). Attendance tables head their first column with what it is (Day, Space) rather than the section's title. The day grid's help shows once, by the first day. A sheet note's Add says what is missing rather than staying disabled. The running order has a Line-up column only when an event has one. An empty plan links to the timetable. A starred event's star is filled rather than struck through, which read as not starred. On a phone an event's place and category always take their own line, so rows line up. The festival home marks today among its days while it runs.

## UI/UX pass 3 (FE-39, 6 December 2026)

- **The engagement panel without the festival's days.** `companies.engagement-panel`'s festival information no longer reads or returns `days`; the panel shows the festival's name, the act's slots, the information, the map and the timetable link. Tested in `engagement-panel.test.ts`.

## UI proposals (6 December 2026)

- **Quiet section Saves.** On a festival's page each section's Save (and the map's "Use this map") is an outline button; the life cycle (Announce, Withdraw) stays the one primary.
- **The timetable remembers List or Grid.** `useFestivalTimetableView` reads `?view=` first, then the cookie `proscenium-timetable-view`, then lets the width decide. Choosing sets both; unchoosing clears both. The cookie is declared in `core.browser-storage` (`festival.timetable-view`, not essential, a year), so it is in the cookies table of the privacy notice. Being a cookie, the server draws the kept view on the first render.
