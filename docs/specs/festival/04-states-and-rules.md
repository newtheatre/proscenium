# 3. States and rules

Two records have a life cycle, a festival and a work. Everything else follows core: a starred event is only as alive as its performance, and a venue-day sheet is drawn from what core holds at the moment it is read. Rules are numbered for the test plan.

## A festival

Stored states are `draft`, `announced` and `archived`. Two more are worked out, never stored: **running** while today's operating day is one of its days, and **over** once its last day has passed.

| From | To | Who | Rule guarding it |
| --- | --- | --- | --- |
| (none) | draft | `festival.festival.manage` | **FS-1.** The season exists and is not archived, and has no festival yet (unique `season_id`). A season keeps its own state; being a festival changes only how it is shown |
| draft | announced | `festival.festival.manage`, or the system | **FS-2.** The season is published and the festival has at least one day. By hand when `opens` is `manual`; on `programme-planning.plan.published` for the season when `with-plan`, or on `core.season.published` if the programme went up first (a published production in the season has a scheduled date); by task `festival.open-timetables` when `at-time` and `opens_at` has passed. `announced_at` is set once and never cleared |
| announced | draft | `festival.festival.manage`, confirmed | **FS-3.** Only before the first festival day begins. Plans are kept; feeds drop the festival until it is announced again |
| announced, draft | archived | the system, or `festival.festival.manage` | **FS-4.** On `core.season.archived`, or by hand once over. An archived festival's timetable stays public as its record, starring is switched off and feeds drop it |
| archived | announced | `festival.festival.manage` | **FS-5.** Only while the season itself is not archived |

_Diagram in the [planning doc](https://claude.ai/artifact/1uokAvLAVL6rF1umi1GMBm): Festival life cycle, FS-1 to FS-5, the table above drawn._

**FS-6. Days stay inside the season.** A day outside the season's dates is refused on write. Core announces no event when a season's dates change, so the health check `festival.days-outside-season` warns of any day that has fallen outside, and the timetable leaves it out.

**FS-7. Switching the module off** hides every festival page and the Festival tab; the rows stay, and switching it on again restores them as they were.

## The public timetable

- **TT-1. Who sees it.** Before announcement the timetable answers not found to the public. Holders of `festival.timetable.preview` see it with a "Not public yet" banner, so acts and crew can check their slots.
- **TT-2. What is on it.** Scheduled performances of published productions in the season, on their stored operating day. Cancelled ones stay, marked cancelled, while `public-site.listing.cancelled-visible` is on. Drafts never appear.
- **TT-3. Drawing.** A timed performance is a block from its start to its end. A drop-in performance (`shape` drop-in, C-62) is a band across its opening hours, drawn behind the timed blocks of that column. Two performances overlapping in one non-exclusive space sit side by side.
- **TT-4. After midnight.** A performance at 00:30 sits under the evening before, as its operating day says, and its time reads 00:30, never 24:30.
- **TT-5. Now and next.** A timed performance is on now from its doors time (or start, when it has none) until its end; a drop-in one while it is open. Next is what starts within `festival.timetable.next-window`. During a running festival the festival home opens on now and next; otherwise on the first day still to come.
- **TT-6. Filters.** Category, collection, column, access features, how to get in, timed or drop-in, length (under 30 minutes, 30 to 60, over an hour), a time range within the day, and a search of titles and line-ups. Within one kind a filter matches any choice; across kinds every kind must match. Filters live in the address, so a filtered view can be shared.
- **TT-7. How to get in.** Read from core's `bookingActions` for the performance: just turn up, free reservation, tickets, full, or book elsewhere. Festival never reads Box office's tables.
- **TT-8. Time zone.** Times are the theatre's. When the browser's zone differs, the page names the zone once at the top.
- **TT-9. Wording.** Public pages and public notices of the festival's season use its words, from `festival_festivals` or the wording settings, through `core.public-wording` (C-67). Staff screens and email to staff keep the platform's words.

## The festival site

The setting `festival.site.shape` is `theatre` by default; `festival` makes the whole public site the festival (question 1, option D). Nothing below applies while it is `theatre`.

- **TT-10. The front page.** With the shape `festival`, `/` shows the home (P1) of the announced festival running today; else the announced one that starts soonest; else the one that ended most recently, as its record. With no festival at all, `/` is the site's own home page. That festival is the *current festival* for TT-11 and TT-12.
- **TT-11. Addresses.** `/events` is the current festival's timetable (P2) with every filter of TT-6, its list and grid named "List" and "Timeline" by the wording. `/events/<slug>` is an event's page, the production page of a production in any festival season; while the shape is `festival`, `/shows/<slug>` redirects to it through the public site's production-address point (C-73, a temporary redirect, so switching back is safe). Venue pages stay the public site's (`/venues`, `/venues/<slug>`); Festival adds a section to them through `public-site.venue-section` (C-69): on the list, which venues are in the current festival; on a venue, its events in the current festival by day. Every festival keeps `/festival/<slug>` and its pages for good, the current one included, so two festivals a year (for example `summer-2027` and `winter-2027`) each keep a home and timetable on one site.
- **TT-12. The menu.** Events and Venues first, then the theatre's own pages in the order it sets (for WSAF: Perform, Crew, FAQ). A "Past festivals" list in the footer links every announced festival that is over or archived. Box office, Companies and Front of house links show only where those modules are on.
- **TT-13. Changing the shape back.** Setting `theatre` restores the site's own home and menu at once. Addresses never break: `/events` redirects to the current festival's `/festival/<slug>`, `/events/<slug>` to `/shows/<slug>`, and the public site's venue pages drop Festival's section. The change asks for confirmation, naming the front page the public will see.

_Diagram in the [planning doc](https://claude.ai/artifact/1uokAvLAVL6rF1umi1GMBm): Which festival / shows, TT-10 as a flow._

## My plan

- **PL-1. What can be starred.** A scheduled performance of an announced festival that is not archived and has not ended. Unstarring is always allowed.
- **PL-2. Signed out.** The plan lives in the browser. On sign-in, a non-empty device plan is offered: "Keep the 6 events you starred on this device?" Keeping merges them (a union, `came_from` device) and clears the device copy; declining clears it too.
- **PL-3. Clashes.** Two starred timed performances clash when they overlap, or when they are in different venues and the gap between the first's end and the second's start is shorter than the festival's travel time. Two spaces in one venue need no travel time. Drop-in performances never clash. A clash is a warning beside both events and never stops a star.
- **PL-4. A limit.** At most `festival.plan.max-entries` per person per festival, enforced by a conditional insert whose predicate counts the person's rows in the same statement.
- **PL-5. Telling planners.** On `core.performance.rescheduled`, `core.performance.moved` or `core.performance.cancelled` for a performance not yet ended, job `festival.tell-planners` (prompt lane) sends `festival.plan-changed` to each account with that performance starred, less the accounts any contributor to `festival.told-elsewhere` returns (Box office's ticket holders, BO-74). Accounts are read by subquery on the performance id and sent in chunks of 90.
- **PL-6. Cancelled and withdrawn.** A starred performance that is cancelled, or whose production is withdrawn, stays in the plan struck through until retention removes it.
- **PL-7. The feed.** Starred performances reach a person's calendar through core's personal feed (core.calendar-feed, C-70, ruling R3-12): Festival answers events(accountId, from, to) with their starred performances in announced festivals, cancelled ones as cancelled, drop-in ones as transparent, and public titles only. Core owns the address, its token and its reset, so Festival stores no token.
- **PL-8. Retention.** Task `festival.prune-plans` (daily) deletes plan entries once `festival.plan.keep-for` has passed since the festival's last day.
- **PL-9. The public feed.** `/festival/<slug>.ics` lists every scheduled performance of an announced festival; it needs no token and carries nothing personal.

_Diagram in the [planning doc](https://claude.ai/artifact/1uokAvLAVL6rF1umi1GMBm): Telling planners, PL-5 as a flow._

## A work

| From | To | Who | Rule guarding it |
| --- | --- | --- | --- |
| (none) | draft | `festival.work.manage` on the production | **WK-1.** The production has an exhibition row; the screen creates one on the first work |
| draft | shown | `festival.work.manage` | **WK-2.** A title and an artist name; a price when `sale` is for-sale |
| shown | withdrawn | `festival.work.manage`, or the linked artist | **WK-3.** Takes it off public pages at once; the label sheet leaves it out |
| withdrawn | shown | `festival.work.manage` | **WK-4.** As WK-2 |
| draft | (deleted) | `festival.work.manage` | **WK-5.** Only a draft may be deleted; its image file is detached with it |

_Diagram in the [planning doc](https://claude.ai/artifact/1uokAvLAVL6rF1umi1GMBm): Work life cycle, WK-1 to WK-5, the table above drawn._

- **WK-6. Public showing.** A work shows publicly when it is shown, its production is published, and `works_from` is empty or has passed. Its image shows only when `image_shown` is true and the file is ready; otherwise a plain tile with the title.
- **WK-7. Prices.** With `show_prices` off, no price appears anywhere public. A sold work shows "Sold" and no price. Nothing is ever charged: a price is display only.
- **WK-8. The artist's control.** An artist linked to a work may, from My account, hide its image at once (`image_shown` false) or withdraw the work (WK-3). Staff are told by the notification `festival.work-taken-down`. This mirrors the gallery plan's takedown, for a different record.
- **WK-9. Erasure.** The account link is cleared and the credited name stays, as core does for credits (core question 5, decided). A person who wants the name gone too asks staff, who withdraw the work.

## The venue-day sheet

- **VD-1. Which sheets exist.** One for every festival day and every space that has a column or a performance that day.
- **VD-2. Running order.** The space's performances on that operating day by start time, drop-in ones first as opening hours, each with its line-up (C-61), access features, how to get in, and do-not-photograph where the gallery plan sets it.
- **VD-3. Sections.** Each contributor to `festival.sheet-section` gives rows for (space, operating day). A section the viewer lacks the ability for is left out without a trace. A section that fails or takes longer than two seconds shows "Not available just now" and the rest of the sheet still renders.
- **VD-4. Printing.** One A4 page per sheet, black on white, with "Printed at 09:12. The live sheet has any later changes." The print is a view of the live sheet, never a stored copy.
- **VD-5. Notes.** Append-only, newest first, written by holders of `festival.sheet.note` and read by holders of `festival.sheet.view`. The box reminds the writer that incidents belong in an incident report.

## Attendance

- **AT-1. Inside now.** For a column, the sum of `inside` from `festival.headcount` over the performances on now (on now as TT-5 says, from its doors, so people counted in before the start show), against the performance's capacity (core's `capacityOf`). At or above `festival.control.warn-at` of capacity the tile turns amber; at capacity, red.
- **AT-2. Periods.** Attendance by day, column, collection and production is read through core's `readMeasure` from Box office's figures. Festival stores no count.
- **AT-3. Without counts.** With Box office off, or no contributor to `festival.headcount`, the control screen and attendance page say "No door counts are being taken" instead of showing zeros.
- **AT-4. Refresh.** The control screen reads again every `festival.control.refresh`, and on returning to the tab; it never shows a figure older than twice that without saying how old it is.
