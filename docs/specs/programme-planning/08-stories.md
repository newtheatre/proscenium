# 7. Stories

Thirty-four stories, PP-01 to PP-34, and three for the support module occupancy, OC-01 to OC-03, at the end. PP and OC are new prefixes, checked unused in the repository on 23 November 2026. The gate is the smallest thing a programmer would use: plan a season on the board with entries typed in, and publish it. The call comes in the first release; Companies, Festival and import tie-ins are later because they wait for those modules.

## Gate (6)

| Id | Story | Acceptance criteria | Rules |
| --- | --- | --- | --- |
| PP-01 | As a programmer I start planning a season | "Start a plan" on a season makes one plan with the season's dates and the settings' day hours. A second start for the same season opens the existing plan. The season's console page gains a Programme tab | E1 |
| PP-02 | As a programmer I put what we might programme into the tray | I add an entry with a title, kind, running time, get-in, get-out and how many performances it wants, or bring an existing draft production of the season onto the board, or all of them at once. Entries with fewer placements than wanted show in the tray, accepted first | E2, W9 |
| PP-03 | As a programmer I see every space's day on one board | Spaces across, time down, one day at a time. Scheduled performances, closures and room bookings show behind my plan's placements, labelled only where I may see them. Up to 30 spaces and 14 days load in one read | O1 to O4, W12 |
| PP-04 | As a programmer I place, move and remove shows by dragging | Dropping an accepted entry makes a draft performance of its running time in that space; dragging moves it; Remove deletes the draft. Every action also works from the keyboard. If someone else changed the plan since I loaded it, my move is refused with "Someone else changed the plan just now" and the board reloads | P3, P6, P7, P8 |
| PP-05 | As a programmer I see what will stop the plan publishing | Two shows in one exclusive space, a blocking closure, a gap under core's turnaround, and a room use that does not yield show as hard warnings with a red bar, in the same words the publish will use. Moving the block to a clear time clears the warning at once | W1, W2, W3, W5, W13 |
| PP-06 | As a programmer I publish the season in one step | The review lists what will be scheduled, what stops it, what it bumps, and who will be told; the button carries the count. Publishing schedules every draft placement or none; if core refuses any, the refusal lists each and nothing changed. If the plan changed after I opened the review, it refuses quoting both counts. Nothing goes on sale | U1 to U5, U7 |

## First release (18)

| Id | Story | Acceptance criteria | Rules |
| --- | --- | --- | --- |
| PP-07 | As a programmer I decide entries that did not come from a call | Accept creates the draft production with the entry's details and turns its pencils into draft performances, in one unit; pressing it twice creates nothing twice. Decline and Withdraw delete its pencils. I cannot decide an entry I am on | E3 to E7 |
| PP-08 | As a programmer I open a call for the season | I attach a form to the season's call slot with opening and closing times; the "Call for proposals" and "Festival call" templates come with their answers bound to entry fields. A form there cannot take payment. A second form for the same season is refused | C1 to C3 |
| PP-09 | As a proposer my answers arrive as an entry | Submitting creates the entry in the same save, with running time, entry windows, needs, rights status, slot choices and people filled from bound answers. Resubmitting while it is a candidate updates it; after a decision it does not | C4, C5 |
| PP-10 | As a programmer accepting in review creates the show | The form's accepting transition runs `programme-planning.accept-entry` once: the draft production, its credits from the proposed team, collections, the entry's link, and `entry.accepted` with rights status, together or not at all | E3, E4 |
| PP-11 | As a programmer a declined or withdrawn proposal leaves the board | Declining in review, or the proposer withdrawing, removes the entry from the tray and deletes its pencils. Withdrawing an accepted entry removes its drafts and is refused while any performance is scheduled, pointing to core's cancellation | E5 to E8 |
| PP-12 | As a programmer I pencil shows not yet decided | A candidate dropped on the board makes a dashed pencil. Spaces' calendar and Rehearsals' planner show it as "Pencilled" and are not stopped by it. Accepting turns option-1 pencils into draft performances | P1, P2, E4 |
| PP-13 | As a programmer I am warned about changeovers and entry windows | A gap shorter than the space's changeover, or the two entries' get-out and get-in, warns; so does a time outside the entry's can windows or inside a cannot. A met preference shows a tick | W4, W6 |
| PP-14 | As a programmer I am warned when someone would be in two places | A person on the entry, or credited on its production, who is busy elsewhere in the window (another placement, a pencil, a rehearsal call) warns, naming them and the other commitment | W7 |
| PP-15 | As a programmer I match shows to suitable spaces | Tech needs come from a vocabulary I can extend. I record what each space offers. A required need the space lacks warns; a preferred one is a note | W8 |
| PP-16 | As a programmer I accept a warning I have weighed | Acknowledge, with an optional note, stops a soft warning asking for attention; it comes back by itself if the facts change. Hard warnings cannot be acknowledged | W11 |
| PP-17 | As a programmer I plan an ordinary season in weeks | Season view shows spaces against days with counts; I define offered slots (space, days, pattern from a run preset, takes); dropping an entry on a slot makes one draft per occurrence up to what it wants, refused when the slot is full. Proposers can choose slots in the call | P4 |
| PP-18 | As a programmer I put acts into a showcase | Dropping an entry on a performance adds it to that performance's line-up after I confirm; the act's notice names the host performance and its place in the order | P5, N7 |
| PP-19 | As a programmer I place an exhibition across opening hours | An entry of shape drop-in places as a band from opening to closing, drawn across the time, and counts as using the space for that whole time | P3 |
| PP-20 | As an act I am told my slots once | After publish each contact gets one message listing every slot with venue, space, day and times. A later change sends only what changed, old beside new; a cancelled slot says so. Pencils are never told | N1 to N3, N6, N8 |
| PP-21 | As a programmer I control when acts are told | With sending automatic, changes after publish are gathered for 30 minutes so ten drags make one message. With sending manual, nothing goes until I press Tell acts, which shows who will get what | N4, N5 |
| PP-22 | As a proposer I follow my entry | Under my account, My entries shows each entry's state in plain words and, once told, its slots. I see nothing of reviewers' scores or staff notes | `entry.view-own` |
| PP-23 | As a programmer I set up spaces for planning | In the cog modal I choose which spaces are on the board and their order, each one's changeover, and the tech features it offers. A changeover below core's turnaround is shown raised to it | W4, W8 |
| PP-24 | As a theatre I keep unsuccessful proposals only as long as I need | Declined and withdrawn entries are deleted with their entry windows and pencils when the retention period passes. Shortening the period asks for confirmation and says how many will go | Part 2 |

## Later (10)

| Id | Story | Waits for | Rules |
| --- | --- | --- | --- |
| PP-25 | As a programmer I see another programmer's moves as they happen | The realtime hub's channel for console pages | P8 |
| PP-26 | As a programmer I keep a second and third option and swap to one |  | P9 |
| PP-27 | As a programmer I adopt draft performances made elsewhere |  | P10 |
| PP-28 | As a programmer Companies' engagements wait in my tray and their contacts are told | Companies | Points entry-source, entry-contacts |
| PP-29 | As a festival programmer the board's days are the festival's days | Festival | Point board-days |
| PP-30 | As a programmer I import entries from a spreadsheet, and later a pretalx export | Core's programme import (C-63) for the shared format | Point import-format |
| PP-31 | As a programmer I publish one day or one collection at a time |  | U6 |
| PP-32 | As a programmer I read the plan on my phone |  | Part 5 |
| PP-33 | As a committee member I see entries by state and the share placed in Reports | Reports' `core.measure` | Part 4 |
| PP-34 | As a programmer I see funding asked for and awarded on an entry | Budgets and claims | Point entry-panel |

## The occupancy support module (3)

Question 1 was decided (d) on 23 November 2026: the engine is the support module `occupancy`, not core. It has no switch and is on while any module that requires it is on (this module, Spaces, Rehearsals). Its stories are this spec's; the module kind itself and the Modules screen change are core story C-65 (Integration R3-03). It owns no tables, so it has no id prefix.

| Id | Story | Acceptance criteria | Rules |
| --- | --- | --- | --- |
| OC-01 | As a module that shows a space's time, I read everything occupying a set of spaces in a window in one call | `occupancy({ spaceIds, from, to })` returns per space an ordered list: kind, source module, start, end, yields, record reference, and a label or "Busy". Performances, closures and public holidays come from core; every `core.space-busy` contribution is included. More than 31 days or 30 spaces is refused | O1 to O4 |
| OC-02 | As a module that shows a space's time, I draw it with one read-only grid | `OccupancyGrid` draws spaces against time in the eight calendar colours, with a word and a border for kind; it takes slots so the board can add drag and the tray, and Spaces' calendar (UI-35) can reuse it | O2, Interface calendar rules |
| OC-03 | As an administrator I can see that occupancy is on and why | Admin > Modules lists Occupancy with its state and "Needed by" naming the switched-on modules that require it; it has no switch. With none of them on it reads Off, and its service is not mounted | C-65 |

## Order of work

1. Foundations and core first: C-65 (the support-module kind), then OC-01 to OC-03, and the write services from the Festival-ready changes (`createProduction`, `createPerformance`, `movePerformance`, `schedulePerformances`). The gate cannot start without them.
2. Gate, in order PP-01 to PP-06. The publish proof (part 8) runs with PP-06.
3. The call (PP-08 to PP-11), then pencils and soft warnings (PP-12 to PP-16), then the season shape (PP-17 to PP-19), then telling acts (PP-20 to PP-22), then PP-23 and PP-24.
4. If time runs short, cut from the end of the first release: PP-19 and PP-18 first, then PP-17. A festival needs PP-18 and PP-19 more than PP-17; NNT the reverse.

## As built: the occupancy module (24 November 2026)

OC-01 to OC-03 are built in `layers/occupancy` on the kit's support-module kind (C-65, `support: true`; kit README, "Modules, records, facts and pages").

- **OC-01.** `occupancy({ spaceIds, from, to }, actor)` from `#modules/occupancy`. Each item carries `kind`, `module`, `from`, `to`, the operating days `day` and `lastDay`, `yields`, `record` and `label`. A performance's label is its production's title where the reader holds `core.production.view` on it; a closure's or holiday's title is always shown, since it says why the building is shut and never names a person; a contribution's label is the contributor's (O2). A closure that does not block performances, and every public holiday, yields. Refusals: `occupancy.too-long` (over 31 days), `occupancy.too-many-spaces` (over 30), `occupancy.window`, and `core.module.off` while no requirer is on.
- **`core.space-busy`** is declared by core here, as a code point (contract `layers/core/server/points/space-busy.ts`); core's `isSpaceFree(spaceId, from, to, { except })` now counts its contributions.
- **OC-02.** `OccupancyGrid` (`layers/occupancy/app/components/OccupancyGrid.vue`): spaces against operating days, each block drawn by core's `CalendarBlock`; a `look` prop chooses colour, edge and word per item, and `cell` and `block` slots let the board add drag and the tray. A list at phone width.
- **OC-03.** Admin > Modules lists support modules under "Comes on with other modules", with On or Off, "Needed by" while on and what would bring it on while off, and no switch.

## As built: the gate's first slice, PP-01 and PP-02 (24 November 2026)

Built in `layers/programme-planning`, with the plans, entries and placements tables of part 2 (`programme_planning_plans`, `_entries`, `_placements`). The other ten tables arrive with the stories that use them.

- **PP-01.** `POST /api/programme-planning/seasons/<season>/plan` starts the plan with the season's dates and the `board.day-starts`, `board.day-ends` and `publish.productions` settings, and announces `programme-planning.plan.started`. A second start returns the existing plan with `started: false`. `<season>` is the season's id or web address throughout. The overview, `GET /api/programme-planning/seasons/<season>`, gives the plan (or null), its entries by state, placed against wanted, and what the reader may do.
- **The Programme tab.** Core has no console page for a season (its record resolver points at the productions list), so there is no tab to add. The list of seasons at `/console/programme` is the way in, with "Start a plan" on each season the reader may plan, and the season's plan is `/console/programme/<season>` as part 5 gives it.
- **PP-02.** `POST /api/programme-planning/plans/<id>/entries` takes a typed-in entry as a candidate (E3: it is decided later). `POST .../bring` brings a draft production of the plan's season onto the board already accepted (E2), its existing draft and scheduled dates placed with it (added 1 December 2026, so an imported festival programme can be published from the board), refusing one from another season (`programme-planning.entry.other-season`), one no longer a draft (`.not-draft`) or one already on a board (`.already-on-board`). `POST .../bring-all` (added 1 December 2026, so a whole imported programme comes on in one step) brings every such production at once, up to 200 in one go, in one batch that is refused as `programme-planning.entry.changed` if one is brought elsewhere meanwhile, and answers `{ brought }`. The dialog offers it as "Bring all N" when there is more than one. `GET .../productions` lists what can be brought. `GET .../entries` lists entries accepted first, then candidates, each with `placed` (its placements whose performance is not cancelled) and `inTray` (W9). Both writes raise the plan's `version` and are refused on a closed plan.
- **Abilities.** All grants reach a plan through its season: the plan's record resolver names the season as its parent and the entry's names the plan, so a grant on one season reaches nothing in another (tested). Declared so far: `plan.view`, `plan.manage`, `placement.manage`, `entry.view`, `entry.manage`. `plan.publish` and `entry.decide` are declared with PP-06 and the accept action, since the conformance check refuses an ability nothing requires. `entry.decide` will act on `programme-planning.entry` rather than the plan, so the kit's `owner: 'refuses'` can stop a person deciding their own entry (it needs a record with an owner column). The `programmer` preset holds `plan.manage` until then.
- **Not yet:** the board (PP-03 to PP-05) and publishing (PP-06) wait on core's `createPerformance`, `movePerformance` and `schedulePerformances` (C-68, PR 693). The retention setting is declared; its sweep of declined and withdrawn entries comes with declining.

## As built: the board's Day view, PP-03 (24 November 2026)

- **The read.** `GET /api/programme-planning/plans/<id>/board?day=<date>` answers the fourteen-day stretch of the board holding that day, counted from the board's first day, with `before` and `after` (the days either side, inside the board) for Earlier and Later; `from` and `to` ask for any window of up to fourteen days instead (`programme-planning.board.too-long` beyond). Each day carries the instants of the plan's first and last hour (00:00 as the last hour means midnight). Spaces are core's active, performable spaces in active venues, at most 30, until planning profiles (screen 11) choose them. What takes each space is the occupancy service's answer (OC-01), so labels follow O2; an item that is one of this plan's placements carries `placement: { entryId, title }`.
- **The screen.** `/console/programme/<season>/board`, opened from the plan with "Open the board". The tray sits beside the board; the days of the stretch are tabs, with Earlier and Later. `ProgrammePlanningDayBoard` draws spaces across and time down, one row per hour, each block with core's `CalendarBlock`: this plan's placements in colour 1 in front, everything else grey (colour 8) behind with occupancy's kind word, its edge by kind. At phone width it is a list by space and time, and says placing needs a wider screen.
- **Not yet:** dragging, the keyboard route and the live reload (PP-04), and warnings (PP-05).

## As built: placing, deciding and publishing, PP-04 to PP-07 (29 November 2026)

- **PP-07.** `POST /api/programme-planning/plans/<id>/entries/<entry>/<decision>` with `accept`, `decline` or `withdraw` and the board's `version`, under `entry.decide` on the entry, so a person whose account is the entry's applicant is refused (`owner: 'refuses'`). Accept makes the draft production of the plan's season with the entry's title, kind and running time through core's `createProduction`, and marks the entry accepted on a statement that expects one candidate row, so pressing it twice is refused with `programme-planning.entry.decided` and makes nothing twice. Decline and Withdraw delete the entry's draft placements and their draft performances; Withdraw is refused while any of its performances is scheduled (`programme-planning.entry.scheduled`). Each announces an internal event: `programme-planning.entry.accepted`, `.declined` or `.withdrawn`. Turning pencils into draft performances joins with the pencils (PP-12).
- **PP-04.** `POST .../placements` places an accepted entry (`programme-planning.placement.not-accepted` otherwise) in a space at a start, for its running time, through core's `createPerformance`; `PATCH .../placements/<performance>` moves a draft keeping its length; `DELETE` removes a draft placement and deletes its performance through core's new `deletePerformance`. A scheduled placement is refused (`programme-planning.placement.scheduled`). Every write carries the version the screen loaded and is refused with "Someone else changed the plan just now." (`programme-planning.plan.changed`, 409) when anyone has written since (P8); the screen reloads on that refusal. Placing is from dialogs too: Place from an entry's menu in the tray, and Move and Remove from "Placed on this day"; these are the keyboard's route.
- **PP-05.** `warningsIn` (`server/warnings.ts`) is the one function both the board and the publish review use (W13). From occupancy's items for each space it names, per draft placement: another show in an exclusive space (`space-taken`), a closure that blocks (`closed`), a gap under core's turnaround (`turnaround`) and a room use that does not yield (`room-in-use`) as hard; a closure that does not block (`closed-note`) and a yielding booking it would bump (`bumps`) as soft. The board marks a placement with a hard warning "Will not publish". Each warning names the other item by its record, and by its label only where the reader may see it (O2).
- **PP-06.** `GET .../publish` is the review: the plan's version, the count of draft placements, each with its warnings, and the productions that will be published with the season or stay drafts because core's `publishingNeeds` says they are not ready. `POST .../publish` takes the version and count reviewed and refuses when either has moved, quoting both ("You reviewed 1; there are now 2."), when there is nothing to publish, when any hard warning stands (`programme-planning.publish.clashes`), or when core's `schedulePerformances` refuses any performance (`programme-planning.publish.refused`, listing each); otherwise every draft is scheduled, the ready productions published, the plan marked published and `programme-planning.plan.published` announced, in one unit. Nothing goes on sale. It needs `plan.publish` (fresh within 12 hours), which the programmer preset now holds with `entry.decide`; the board shows Publish only to holders.
- **Who will be told (added 1 December 2026).** The review counts the people the scheduled slots will be told to, each once: the applicant and the contacts still told of each accepted entry being scheduled, as the notices count them (N2). With sending manual it says they are told when the programmer presses Tell acts (N5).
- **Later.** The board reloading by itself came later (below, 1 December 2026).

## As built: dragging on the board, PP-04 (29 November 2026)

- An accepted entry with a running time has a grip in the tray ("Drag <title> onto the board"); dropping it on a space's column places it, and a draft placement of this plan is dragged by its block to another time or space. Both go through the same writes as the dialogs, with the board's version, so a stale board refuses and reloads as before. Built with `@dnd-kit/vue` and its pointer sensor, so a finger works as well as a mouse; the dialogs stay the keyboard's way.
- The start is where the dragged thing's top edge lands against the column, snapped to the quarter hour and kept inside the day (`app/utils/boardDrop.ts`). A scheduled placement, and anything that is not this plan's, does not drag.
- **Not yet:** a drag shows no ghost of the block's length while it moves.

## As built: pencils, PP-12 (29 November 2026)

- **The tables.** This slice's migration adds the rest of part 2 but `entry_people`, which comes with the call (PP-09) and its merge handler: offered slots, entry windows, entry needs, slot choices, space profiles and features, pencils, acknowledgements and notices. Acknowledgements are about the programmer who wrote the note (`subject: 'by'`), since a free-text note must have a subject.
- **PP-12.** `POST /api/programme-planning/plans/<id>/pencils` pencils a candidate (`programme-planning.pencil.not-candidate` once decided; `.no-length` without a running time) in an active, performable space for its running time, with `option` 1 to 3; `PATCH` and `DELETE .../pencils/<pencil>` move it, keeping its length, and rub it out. Each carries the board's version (P8). A candidate in the tray drags onto a space as a pencil, or "Pencil in" from its menu; a pencil drags like a draft, and Move and Rub out sit in "Placed on this day". Pencils are drawn dotted, an option 2 or 3 labelled "Option 2".
- Pencils reach everyone else through `core.space-busy` (kind `pencil`, yielding), so core, Spaces' calendar and Rehearsals' planner show "Pencilled" and are never stopped by one; the entry's title shows only to holders of `entry.view` on its plan. Only candidates' pencils are offered.
- **E4 to E7.** Accepting turns the entry's option-1 pencils (not line-up ones) into draft performances of the new production in the same unit, and every pencil of the entry goes; declining and withdrawing rub them all out.
- **Not yet:** pencils into an offered slot (PP-17). Pencils into a line-up and warnings on pencils came later, below.

## As built: planning spaces, PP-23 (29 November 2026)

- **Screen 11** is `/admin/modules/programme-planning/spaces`, "Planning spaces", a tab of the board's cog window as well as Admin. Its spaces on the board are listed in the board's order, left to right; each is dragged by its handle, moved with the arrow keys on the handle, or moved left and right from its menu (`PUT /api/programme-planning/spaces/order`). "Take off the board" folds a space below a divider, from which "Put on the board" brings it back.
- **Changeover and features** are set per space in one dialogue (`PATCH /api/programme-planning/spaces/<space>`, any of `onBoard`, `changeoverMinutes` (null for the setting) and `featureIds`). The list says the changeover in effect: the space's own, the default, or "raised to the turnaround" when core's `core.programme.turnaround` is longer (W4, `shared/spaces.ts`). A feature not in `programme-planning.tech-need`, or retired, refuses with `programme-planning.space.feature`; a space that is not active and performable refuses with `programme-planning.space.unknown`.
- **The vocabulary** `programme-planning.tech-need` ("Tech needs") ships with the eight starting terms of part 4 and is the theatre's to edit on the module's Lists tab.
- **The board** shows only spaces on the board, set-up ones first in their order, then any never set up in core's order. Every space listed in a reorder gets a profile, so the order holds.
- **Who.** Set-up is theatre-wide, so its routes check `programme-planning.plan.manage` with no season: a holder for one season alone does not reach it.
- **Not yet:** the board's warnings that use the changeover and the features (W4, W8) come with PP-13 to PP-16.

## As built: the entry page, screen 6 (29 November 2026)

- **`/console/programme/entries/<id>`**, a record page, opened from the tray's "Open entry" and wherever an entry is linked (its record resolver now points here). The facts strip gives kind, running time, get-in and get-out, performances wanted and rights; the Details tab holds the staff note, the entry windows and the tech needs; "On the board" lists its placements and pencils, soonest first.
- **Editing** (`entry.manage` on the entry): "Edit details" changes kind, rights status, get-in, get-out, performances wanted and the staff note, and for a candidate the title and running time too (`PATCH /api/programme-planning/entries/<id>`). An accepted entry's title and running time are its production's, so changing them refuses with `programme-planning.entry.production-owns`; a declined or withdrawn entry refuses with `programme-planning.entry.closed`.
- **Entry windows (W6)** are added and removed one at a time on the page and sent as the whole set (`PUT .../windows`, at most 40, each ending after it starts). **Tech needs (W8)** are two pickers, required and preferred, from `programme-planning.tech-need`, saved as one set (`PUT .../needs`); a term not on that list, or retired, refuses with `programme-planning.entry.need`.
- Every change raises the plan's version, so an open board reloads before its next write, but is not itself checked against a version: the entry page is not the board.
- **Not yet:** the response, people, slot choices and notices (they come with the call, PP-08 to PP-11 and PP-20); the warnings that read windows and needs (PP-13 to PP-16).

## As built: soft warnings and acknowledging, PP-13 to PP-16 (29 November 2026)

- **W4, changeover.** In an exclusive space, a placement closer to another performance than the larger of the space's changeover (its own, else the setting, never below the turnaround) and the earlier show's get-out plus the later one's get-in warns "Changeover too short". Closer than the turnaround stays the hard "Too close to another show". Get-in and get-out are known only for this plan's own placements; other performances count as none.
- **W6, entry windows.** The placement widened by get-in and get-out warns "Outside when it can play" when the entry has "Can" windows and none holds it, or when it touches a "Cannot". Inside a "Would rather" window the day's list says "At a preferred time".
- **W8, tech needs.** Each required need the space does not offer warns, naming it; a preferred one is a note. **W10.** A placement more than five minutes off the running time is a note.
- **Severity.** Every warning now says `hard`, `note` and its `key`. Hard warnings label the block "Will not publish"; a soft one still asking for attention labels it "Needs a look"; notes are said in the day's list and ask for nothing. The publish review lists only soft warnings still asking for attention.
- **W11, acknowledging (PP-16).** `POST /api/programme-planning/plans/<id>/acknowledgements` with `key` and an optional `note`, or `withdraw: true`, under `placement.manage`. Rows are appended; the latest for a key stands. A hard warning or a note refuses with `programme-planning.warning.hard`. The key is the kind, the placement and core's `shortHash` of every fact the warning rests on (both shows' times, the changeover, the windows, the need), so moving either show, or changing a window, makes a new warning that asks again. In the day's list, each soft warning is acknowledged from the placement's menu, with a note, or the acknowledgement withdrawn.
- **W7 (in two places)** is built with the entry's people (see below). Warnings on pencils and the board's side panel of warnings came later, below.

## As built: the entries list, screen 5 (29 November 2026)

- **`/console/programme/<season>/entries`**, "Entries", reached from the plan's "All entries". It lists the plan's entries with title (the production's once accepted), state, kind, where each came from and placed against wanted, from `GET /api/programme-planning/plans/<id>/entries/list` (`entry.view` on the plan), declared as the list `programme-planning.entries` (`shared/lists.ts`, `server/lists/entries.ts`).
- **Views:** On the board (candidates and accepted, the default), To decide, and All. **Filters:** state, kind, where it came from, and whether it still wants placing (fewer live placements than wanted, W9). Sorted by title or when added.
- A row opens the entry page; its menu, or a right-click, offers Open and, to holders of `entry.manage`, Accept, Decline and Withdraw through the same decision route as the board, with the plan's version.

- **Later:** the "has warnings" and collection filters followed on 29 November, and search by title with the entry people migration (both below).

## As built: the call, PP-08 to PP-11 (29 November 2026)

- **The slot** `programme-planning.call` takes one form per season (`limit: 1`, C1), attached by holders of `programme-planning.plan.manage` on the season; a second refuses with forms' `forms.slot.full`. The call opens and closes at the placement's own times (C2). Forms has no payment at all, so a call form can take none (C3).
- **The templates** "Call for proposals" (`programme-planning.call`) and "Festival call" (`programme-planning.festival-call`) ask for the title, a pitch, running time, performances wanted, whether performing rights are needed, get-in, get-out and the tech needs, offered by the vocabulary's starting names. Their stages are Received, Being considered, Changes asked for, Accepted and Not this time.
- **Deviation from C4: no bindable writer.** Forms has no `forms.bindable` point and runs nothing in the submission's unit, so the templates' arrival move (a system move from Received, taken by every proposal since the title is required) and the resubmit move carry the outcome action `programme-planning.make-entry`. The entry is made in the action's job just after the response is stored, not in the same save; until that job has run, the response has no entry. It is keyed by `source_ref` `forms:response:<id>`, and the season's plan is started if it has none.
- **What make-entry writes.** Title, running time, get-in, get-out and performances wanted, each kept inside the column's bounds; rights `needed` for yes, `none-needed` for no, `unknown` unanswered; tech needs whose chosen names match a current term of `programme-planning.tech-need`, as required. The kind is `own`, for the programmer to change. A resubmission updates a candidate (C5); once the entry is decided the run ends as skipped, saying the entry is the programmer's now.
- **Accepting (PP-10)** is the action `programme-planning.accept-entry` on the Accept move: it makes the draft production through E4 and links the run to it (`core.production`); run twice, it finds the entry accepted and does nothing more. Forms itself refuses anyone deciding their own response, and the action skips a decider who is the applicant as a second guard.
- **Declining and withdrawing (PP-11)** are listeners: `forms.response.decided` with `declined`, and `forms.response.withdrawn`, take a candidate off the board (E5, E6; reasons `call` and `applicant`) and rub out its pencils. A decided entry is left as it is. In the templates a proposer can withdraw only while the proposal is back with them, since forms allows withdrawing in a pending or returned stage.
- **Entry windows and collections from answers (PP-09, 1 December 2026).** The templates gain "Times it can or cannot play", a repeating group of a choice (can, cannot, would rather) and two date-times, and "Is it part of any of these?", a record question on the new source `programme-planning.collection` (the theatre's published collections, named with their season). make-entry takes the group through forms' new repeating input `windows` (fields `kind`, `from`, `to`) and writes the windows as a set in the theatre's time zone, leaving out one that ends before it starts; at most 40, as on the entry page. The collections asked for are kept only where they are the plan's season's or of no season and not archived, on the statement. Both are written again on a resubmission while the entry is a candidate.
- **The board deciding a call's entry (1 December 2026).** Accept and Decline on a call's entry also move its response to the form's Accepted or Not this time stage, in the same unit, through forms' `decideSlotResponse`: the decision move open from where the response is now, made as the decider would make it in review. So the decider also needs `forms.response.decide` on the form (`forms.decision.not-allowed`), and a proposal back with its proposer cannot be decided until the changes come back (`forms.decision.not-open`). The proposer is told as they would be from the review. The move then runs accept-entry, which finds the entry accepted and links its run to the production, and announces the decision, which leaves a decided entry alone. Withdraw on the board leaves the response where it is.
- **The team from answers (PP-09, PP-10, 1 December 2026).** The templates gain a page "Who is in it": a repeating group of name, what they do, which part of the credits (Cast, Creative team, Production team, Crew, Band) and an optional email address. make-entry's `team` input (fields `name`, `role`, `email`) adds each one whose address is the verified address of an account still standing to the entry's people as a member, not told; someone already on the entry is left as they are, and nobody is taken off by a resubmission. accept-entry's `team` input (fields `name`, `role`, `section`) credits everyone named on the new production by printed name, with no account linked, so nobody is told of a credit a proposer gave them; the section is matched by its words to `core.credit-section`, or else the first. When the board accepted the show before the review's action ran, the action credits the team then, once, while the production has no credits.

## As built: My entries, screen 12 and PP-22 (29 November 2026)

- **`/account/entries`**, "My entries", and a card on My account shown only to somebody who has applied (`core.account-section` `programme-planning.mine`, counted by `core.count` `programme-planning.mine`). Each entry the person applied for, newest first, with its season and its state in plain words: Being considered, Accepted, Not this time, Withdrawn.
- **Slots** show only once the act has been told of them (a placement with `told_fingerprint`) and while the performance is scheduled, as start, end, space and venue (`GET /api/programme-planning/mine`). Until then the entry says what happens next.
- Nothing a reviewer or programmer wrote is read: no staff note, scores or warnings. Entries are found through the account scope, so a merged account sees its other half's.
- **Who.** The route is open to anyone signed in and answers only their own entries, which is what `entry.view-own` (part 6) describes; no separate ability is declared.
- **Not yet:** the told slots fill once telling acts (PP-20, PP-21) is built. Entries a person is a contact on followed with `entry_people` (below).

## As built: telling acts, PP-20 and PP-21 (29 November 2026)

- **What a placement was told.** Each placement keeps what its act was last told in `told_fingerprint`: the space, start and end as `space|start|end` (a hash only if that would pass 64 characters), or `cancelled`. A placement is owed a word when its scheduled performance differs from that, or when it was cancelled after being told. Drafts and pencils (N8) are never told; line-up placements are, naming the host (N7, below).
- **The notices.** An entry told nothing yet gets "When and where <title> is on", listing every scheduled slot (`programme-planning.slots`). After that it gets "A change to when <title> is on" (`programme-planning.slots-changed`), listing only what changed, the new time beside the old, and any cancellation. Sending writes a notice row and each placement's told facts in the same unit as the message, guarded so that two sends cannot both tell (N6), and announces `programme-planning.slots.told`.
- **When (N1, N4).** Publishing queues `programme-planning.send-slot-notices`, which tells every act at once. Afterwards, Programme planning listens for core's `performance.rescheduled`, `.moved` and `.cancelled`. It stamps the placement as changed and queues the job after `programme-planning.notices.gather` (one job per plan). The job sends each entry whose last change is older than that, and comes back for the rest.
- **By hand (N5, screen 10).** With `programme-planning.notices.send` set to manual, the job sends nothing. "Tell acts" on a published plan's overview (`plan.publish`) shows each act owed a word, what they will read and who will be told (`GET /api/programme-planning/plans/<id>/notices`), and sends them all (`POST`, with the count it showed; a different count refuses with `programme-planning.notice.changed`).
- **Who (N2, as far as built).** The entry's applicant, while their account stands. An entry with nobody to tell stays owed and says "Nobody to tell yet". The entry's contacts and `programme-planning.entry-contacts` come with `entry_people`.
- **Deviations.** The two message types are transactional, so there is no `programme-planning.slots` topic to opt out of. Each entry is its own message, rather than one message per person across all their entries.

## As built: keeping unsuccessful entries, PP-24 (29 November 2026)

- **The sweep.** The weekly task `programme-planning.sweep-unsuccessful` (Mondays, 04:20) deletes every declined or withdrawn entry decided longer ago than `programme-planning.retention.unsuccessful`, with its entry windows, needs, slot choices, pencils, placement rows and notice rows, in one unit. Candidates and accepted entries are never touched, and core's performances and productions stay: a withdrawn entry's drafts went when it was withdrawn, and a cancelled performance is core's. The form response is forms' to keep or delete under its own retention.
- **Shortening.** The setting is `onChange: confirm`, so the settings page asks again before saving, and the next run deletes by the new period.
- **How many go (1 December 2026).** The setting names `confirmNotes`, `GET /api/programme-planning/retention/notes?value=<seconds>` (`plan.manage`), so the confirmation adds how many declined or withdrawn entries were decided longer ago than the new period and will go at the next sweep. The kit's `confirmNotes`, which only a choice could name, now also serves a duration.

## As built: the call page and offered slots, screens 7 and 8 (29 November 2026)

- **`/console/programme/<season>/call`**, "Call and slots", reached from the plan's overview by holders of `plan.manage`. Its first section is the call form: forms' own slot control (`FormsSlotForms`, slot `programme-planning.call`, the season as subject), or, while Forms is off, a line saying to turn it on. Its second is the offered slots.
- **An offered slot** (part 2's `offered_slots`) has a name, a space on the board, a first and last day inside the plan's dates, start times on chosen weekdays as core's run presets hold them, and how many entries it takes (1 to 20). `GET /api/programme-planning/plans/<id>/slots` (`plan.view`) lists them with the count of performances each gives and how many entries are placed in it, the board's spaces, core's run presets (now exported by core's services as `listRunPresets` and `theatreRunPreset`), and whether forms is on. `POST`, `PATCH .../slots/<slot>` and `DELETE` (`plan.manage`) carry the board's version (P8).
- **Refusals:** a name the plan already has (`programme-planning.slot.label-taken`), days outside the plan (`.dates`), a pattern giving no performances (`.empty`), a space not in use or not performable (`.space`). A slot's space, days and times stay while a show is placed in it (`.in-use`); its name and how many it takes still change, never below what it holds (`.takes`). Deleting is refused while a show is placed in it, and takes the entries' choices of it; a pencil in it keeps its place.
- **The editor (screen 8)** is a dialogue rather than a side panel, as the module's other editors are. A new slot starts as the plan's first week with the theatre's usual run preset, and says how many performances its days and times give as they change.
- **Not yet:** dropping an entry on a slot (P4, with the Season view).

## As built: proposers choosing slots, PP-17 (30 November 2026)

- **The question.** Both call templates ask "Which of our slots would suit it?", a record question on the source `programme-planning.offered-slot`, choosing several, first choice first, and bound to make-entry's new input `slots`. Forms' source has no season to go on, so it offers the slots of every plan that is not closed and whose last day has not passed, each named "<slot> · <space>" with its season beside it.
- **What make-entry keeps.** The chosen slots in the order given, at most ten, ranked from 1, and only those of the entry's own plan: a slot of another season is dropped. A resubmission while the entry is a candidate replaces them.
- **Where they show.** The entry's page lists them under "Slots chosen", as "Choice 1 · <space>".

## As built: drop-ins, PP-19 (29 November 2026)

- **The shape.** An entry runs "At set times" (`timed`, the default) or as a "Drop-in across opening hours" (`drop-in`), chosen when it is added and changed on its details. A drop-in needs no running time, so the dialogs hide that field for it, and the tray lets it be dragged without one.
- **Placing and pencilling (P3).** Dropped on the board, a drop-in's performance or pencil runs from the plan's opening to its closing on the board day that contains the drop, whatever time it landed on, and its core performance has shape `drop-in`. Moved, it snaps to the new day's opening hours. It counts as using the space for that whole time, so other placements clash with it as usual.
- **Placing a drop-in in an offered slot** is built with the Season view (below).

## As built: line-ups, PP-18 (29 November 2026)

- **Adding an act (P5).** "Add to a line-up" on an accepted entry in the tray asks which of the day's performances it joins ("Line-up of"), then adds it at the end of that performance's line-up through core's `addLineUpItem`, linked to the entry's production. The entry gets a placement row on the host with `line_up_item_id` set, which counts toward the performances it wants (`POST /api/programme-planning/plans/<id>/line-ups`, with the board's version).
- **Refusals.** A declined or withdrawn entry is refused (`programme-planning.placement.not-accepted`), and a candidate is pencilled instead (below); a host outside the plan's season or cancelled is not found (`programme-planning.line-up.host`); a show cannot join its own performance's line-up (`programme-planning.line-up.own`); core refuses a production already in the line-up.
- **On the board.** A host's block says how many of the plan's acts it holds, and its row in "Placed on this day" names them, each with "Take <act> out of the line-up" (`DELETE .../line-ups/<item>`), which removes the core item and the placement together (I-12).
- **Going with the host.** Removing a draft host removes its acts' placement rows, and core's items go with the performance. Withdrawing an act takes it out of every line-up it was in, even a scheduled host's.
- **Kept apart.** Line-up rows are left out of everything read one row per performance: moving and removing placements, publishing's drafts, warnings and the board's own blocks.
- **Not yet:** dropping an entry on a block to add it (after the Season view work lands, it shares the drag code). Telling an act taken out of a line-up it was told of followed, under N7 below.

## As built: pencils in a line-up, PP-18 (30 November 2026)

- **Pencilling (P1, P5).** "Pencil into a line-up" on a candidate asks which of the day's performances, as adding an act does, and the same `POST .../line-ups` makes a pencil with `line_up_of` set to the host instead of a core line-up item; it answers `{ pencilId }`. The pencil copies the host's space and times, and the entry's page shows "Pencilled into a line-up" at the host's current time. The same candidate twice in one line-up is refused (`programme-planning.line-up.pencilled`).
- **Taking no space.** A line-up pencil is left out of `core.space-busy`, since its host already holds the space, so it draws no block of its own. The host's row in "Placed on this day" names it as "<act> (pencilled)" after the acts, with "Rub <act> out of the line-up". It cannot be moved (`programme-planning.pencil.in-line-up`).
- **E4.** Accepting the candidate adds an act to each option-1 line-up pencil's host that is not cancelled, with its placement row, in the same unit; then every pencil goes. Removing a draft host rubs out the pencils in its line-up.

- **By pointer.** An accepted entry dragged from the tray onto one of this plan's shows in the Day view opens the line-up dialogue with that show chosen, so the programmer confirms before it joins the end of the line-up; the show is outlined while the entry is over it. A candidate, or a placement, dropped on a show does nothing there.
- **Not yet:** pencilling a candidate into a line-up (`line_up_of`). Telling an act taken out of a line-up followed, under N7 below.

## As built: telling acts in a line-up, N7 (30 November 2026)

- **What it says.** An act's slot in a line-up reads "Number <place> in the line-up of <host>: <time, space and venue>", the host being the performance's production. Its told facts add the place to the space, start and end, so a new place is a change it is told of, the old place beside the new.
- **When.** Programme planning also listens for core's `core.line-up.changed`, so a line-up's changes are gathered and sent as a performance's are (N4).
- **Taken out (1 December 2026).** An act taken out of a line-up it was already told of keeps its placement, pointing at no core item, until it is told: its line reads "No longer in the line-up: Number <place> in the line-up of <host>: ...", and sending deletes the placement. Every count of where an entry is placed (the tray, the entries list, slots, the entry page and My entries) leaves such a placement out. An act never told is taken out at once, as before. Put back before it is told, it takes the new item and keeps what it was told, so only a change is sent.

## As built: the entries list's warnings and collection filters, screen 5 (29 November 2026)

- **Has warnings.** Yes lists the entries with a draft placement that will not publish or asks for a look (a hard warning, or a soft one not acknowledged), worked out as the publish review does from the board's occupancy; No lists the rest. The warnings are only read when the filter is on, since they are not stored.
- **Collection.** An entry is in a collection when its own collections name it or its production is in it. The choices are the collections of the plan's season and those of no season, not archived (`GET /api/programme-planning/plans/<id>/collections`).
- **Its own collections (1 December 2026).** On the entry page, "Collections" sets them from the same choices, replaced as a set (`PUT .../entries/<id>/collections`), checked on the statement so a collection of another season, an archived one or an unknown one is refused (`programme-planning.entry.collection`). Accepting puts the production in them (E4); from then they are the production's, shown read-only and changed on the production (`programme-planning.entry.production-owns`).

## As built: an entry's people, title search and company merges (30 November 2026)

- **People (N2, part 2).** `programme_planning_entry_people` holds an entry's contacts and members, one row per person. On the entry page, "People" lists them; a programmer adds someone with the person picker (searched under `entry.manage` at `GET .../entries/<id>/people?q=`), stops or starts telling a contact, or takes them off. The set is replaced as a whole (`PUT .../entries/<id>/people`).
- **Who is told (N2).** A slot notice goes to the applicant and to every contact still told, each once, while their account stands. A member is never told. `programme-planning.entry-contacts` (Companies) is not built yet.
- **My entries.** A contact sees the entry on My entries as an applicant does.
- **Merging two accounts.** `programme-planning.settle-people` keeps one row where both accounts were on one entry: a contact over a member, then one told over one not, then the older. The other row is set aside, so undo needs nothing more. Erasing a person deletes their rows.
- **Company merges (Companies' G5).** Programme planning listens for `companies.company.merged` and moves the entries naming the merged company to the one kept, recording each in `programme_planning_company_moves`, so the undo moves back exactly those.
- **Search.** The entries list searches the entry's own title through its search index; a production retitled after acceptance is found by the entry's title.
- **Retention.** The sweep deletes an unsuccessful entry's people and company moves with it.
- **Not yet:** people from a call's answers. W7 is built below.

## As built: in two places, W7 and P2 (30 November 2026)

- **Who counts.** A placement's people are its entry's people (contacts and members) and, once the entry is accepted, the accounts credited on that performance. A host's line-up acts came later, below.
- **Busy elsewhere.** One read per board or review asks `person-busy` (now in this module's `requires`, so it comes on with it) about every placement's people over the window, widened by the largest get-in and get-out, at most 400 days at a time. Each of a person's other placements on the plan, widened by its own get-in and get-out, and each commitment from `core.person-busy` that overlaps the widened placement, is one warning of kind `two-places`: soft, acknowledgeable, its key resting on the person, the other commitment and its times. Touching times do not clash (U-04). The placement's own performance and its entry's own pencils are left out.
- **Names.** The warning names the person and what holds them ("Sam would be in two places: Rehearsal call") only to readers holding `entry.view`; anyone else reads "Someone would be in two places".
- **Pencils hold people (P2).** The module contributes `core.person-busy` for the people of a candidate entry with pencils, never firm, so Rehearsals' planner and Availability see them too.

## As built: the Season view and placing in a slot, PP-17 and P4 (29 November 2026)

- **The Season view (screen 4)** is the board's second view, `?view=season`, chosen by the Day and Season tabs above it. Spaces on the board are rows and every day of the plan a column. Each day shows how many performances that are not cancelled are on in the space, and a bar of how much of the board's day (`board.day-starts` to `board.day-ends`) they fill, from `GET /api/programme-planning/plans/<id>/season` (`plan.view`), one grouped read scoped to the board's spaces by subquery. Each space's offered slots sit below it as bands across their days, with how many they take and hold.
- **Placing in a slot (P4).** `POST /api/programme-planning/plans/<id>/slots/<slot>/place` with an accepted entry and the board's version (`placement.manage`). The entry gets one draft performance of its running time at each of the slot's times in order, up to the performances it still wants, each placement carrying the slot. The slot is refused once it holds `takes` entries (`programme-planning.slot.full`), with the predicate on every insert so two at once cannot both get in. An entry already in the slot (`.already`), one with all the performances it wants (`.placed-enough`) and a candidate (`programme-planning.placement.not-accepted`) are refused.
- **By pointer and by keyboard.** An accepted entry dragged from the tray onto a band is placed in that slot; "Place in a slot" on its menu does the same from a dialogue, where a full slot cannot be chosen.
- **A drop-in in a slot (PP-19).** It runs once on each of the slot's days, for that day's opening hours, however many times the slot has that day, up to the performances it still wants. It needs no running time.
- **Pencils in a slot (P1 with P4).** A candidate dropped on a slot's band, or sent there with "Pencil in a slot" from its menu, is pencilled at each of the slot's runs (once a day for a drop-in) up to the performances it wants as that option, through `POST .../slots/<slot>/pencil`; more is refused (`programme-planning.pencil.enough`). Pencils never fill a slot. When the entry is accepted, each option-1 pencil in a slot becomes a draft placed in that slot while the slot has room for one more entry, and on its own otherwise.
- **Not yet:** proposers choosing slots in the call.

## As built: the board reloads by itself (P8, 1 December 2026)

- **The room.** Each plan has its own realtime room, `programme-planning.plan:<id>`. `GET /api/programme-planning/plans/<id>/board/live` (`plan.view` on the plan) answers a pass to it, for that person only and for twelve hours, or null where the Worker cannot push (`nuxt dev`). The board trades it for tickets through core's realtime ticket route, and asks for a new pass once one is refused.
- **The news.** Every write that raises the plan's version (`raiseVersion` and `touchAt`) publishes on `programme-planning.board` in that room once its unit commits: the board's own writes, the entry page, a call's proposals arriving and the publish. Open boards read the board, tray, season view and slots again, once for news that arrives together. A missed message costs nothing more than before: the next write against a stale version is refused and reloads.

## As built: the side panel of warnings, warnings on pencils and line-up acts in W7 (1 December 2026)

- **Line-up acts (PP-18 with W7).** A host performance's people now include the people of every act in its line-up, so an act's member busy elsewhere warns on the host, and the host's people warn on their other commitments.
- **Warnings on pencils.** A pencil that takes a space of its own is weighed as a placement is: against what else is in the space (never against other pencils, since its own options may overlap), its entry's windows, needs and running time, and W7 for its entry's people. Every one is a note: a pencil never publishes, so its warnings ask for nothing, cannot be acknowledged and give the block no bar. They are said in "Placed on this day". A line-up pencil takes its host's.
- **The side panel (screen 3).** "Warnings" beside the day's heading, with how many need a look, opens a side panel listing every warning on the days read, grouped by kind in the spec's order with the hard kinds marked "Will not publish". Each row names the show or pencil, its day, time and space, and offers "Show on the board", which goes to its day, and, to whoever may change the plan, Acknowledge or Withdraw. The spec's count on each block's bar is not built: the block is a drag handle, so the panel opens from the heading instead.

## As built: entries withdrawn from outside the board, and deciding an entry you are on (1 December 2026)

- **E6, an applicant erased.** The erasure handler `programme-planning.applicants` withdraws each candidate whose applicant is erased (reason applicant), rubs out its pencils, raises its plan's version and announces `programme-planning.entry.withdrawn`, in the erasure's own stage, before the registry anonymises the entry. An accepted entry is untouched, and a closed plan's entries are left as they are.
- **E8, a production cancelled.** On `core.production.cancelled` the accepted entry of that production is withdrawn with reason production-cancelled; its placements stay as history.
- **E7, an accepted entry withdrawn.** Its draft performances go, and its draft production stays in core on purpose: it is core's record and may already carry details, media or credits. A draft that was never published is deleted from the production's own page.
- **PP-07, an entry you are on.** Besides the applicant (the ability's owner rule), anyone among the entry's people, contact or member, is refused accepting, declining or withdrawing it (`programme-planning.entry.on-it`).
- **The publish review** keeps every warning a draft has when it falls in two of the review's month-long reads, so a hard clash seen only in the first read still stops the publish with the clashes list.

## As built: closing a plan, U8 (1 December 2026)

- **By itself.** The daily task `programme-planning.close-plans` (04:25) closes every open plan whose season's last day is at least `programme-planning.plans.close-after` ago, so with the default of a day a plan closes the day after its season ends. A plan reopened after that closes again on the next run.
- **By hand.** The plan page's menu has "Close the plan" and, once closed, "Reopen the plan", both under `programme-planning.plan.manage` (`POST /api/programme-planning/plans/<id>/close` and `.../reopen`). Closing shows a toast with Undo. Reopening puts the plan back to published if it was ever published, otherwise to planning. Each move raises the plan's version, so open boards reload, and is audited with who or what closed it.
- **Closed.** Every board write, the call's new proposals and the publish are refused with `programme-planning.plan.closed`, as before.

## As built: deciding from the entry, the proposal as sent, and proposing from My entries (5 December 2026)

- **The entry page (screen 6).** A candidate's primary action is Accept, to whoever may decide it (`may.decide`: `entry.decide` and not on the entry); Decline and Withdraw sit in the menu. Accepting goes through the board's own decide call with the plan's version, so a stale page reloads rather than writes. Once accepted the primary action is "Open the production". The facts strip names who proposed it.
- **The proposal.** An entry that came through the call shows "The proposal" at the top of Details, the answers as the proposer sent them (`GET /api/programme-planning/entries/<id>/proposal`), to whoever may read the call form's responses; anyone else sees no section.
- **The plan page (screen 2).** One primary action, "Open the board", then All entries and Call and slots; adding an entry, bringing a production, telling acts and closing the plan are in the menu, so the season's name is never cut short. Tray rows open their entry.
- **My entries (screen 12).** An open call is offered at the top ("Propose a show"). A proposal sent back for changes reads "Changes asked for" and leads to the response with "Send the changes"; any other proposal sent through the call offers "What you sent". `MyEntry.responseId` is the applicant's own response, never another person's.

## As built: the board's menus and panels (6 December 2026)

- **Menus.** What a tray entry, a row of "Placed on this day" and a warning offer is worked out in `useBoardMenus` (unit tested), so the board page only owns its dialogues. Acknowledging stays with whoever may manage the plan.
- **The warnings panel and the publish review** head each group with a real heading: the panel by kind (with "Will not publish" beside a hard kind), the review's "Stops the publish", "Worth a look" and "Stay as drafts". The tray, the day's list and each group's list carry their names for a screen reader.

## As built: the entry page's windows (6 December 2026)

- **When it can play.** Add is never greyed out: pressed with a time missing, or an end before the start, it says so beside the field ("Choose a time after the start."). Each window's menu is named for its kind and times, so a screen reader can tell two apart. The windows and the placed lists fill their sections.

## UI/UX pass 3: the call's stages, its place on the plan and the board's opening (6 December 2026)

Matt approved these on 6 December 2026 from the pass's review of Productions and Programme planning
(its proposals 1 to 3, 6 to 8 and 12).

| Id | Story | Acceptance criteria | Rules |
| --- | --- | --- | --- |
| PP-35 | As a programmer I shortlist proposals and invite some to pitch | The "Call for proposals" template has the stages Shortlisted and Invited to pitch, both in review, reached by "Shortlist" from Being considered and "Invite to pitch" from Shortlisted; a proposal can be accepted or declined from either, and the board's Accept and Decline move it from there. They are the form's own stages: no entry state is added. The festival call keeps its first stages | E4, E5 |
| PP-36 | As a programmer I see where each proposal is in the call | A candidate from the call shows its response's stage, in the form's words, as a badge beside its state on the entry page, in the plan page's tray and in the Entries list's "Call stage" column. The amber badge "Changes asked for" marks one back with its proposer, and the filter "Waiting on the proposer" finds them | Screen 2, 5, 6 |
| PP-37 | As a programmer the plan page tells me where the call is | The facts strip says "Call: Open until 14 Dec, 8 proposals" (or Opens, Paused, Closed), leading to Call and slots for whoever may manage the plan, and a line under it gives the next step: "7 to decide before the call closes", leading to Entries to decide. A proposal back with its proposer is not counted as to decide | Screen 2 |
| PP-38 | As a programmer the console home says when proposals wait for me | Under Needs doing, for holders of `programme-planning.entry.decide`: "8 proposals to decide (call closes 14 Dec)", with each season's count leading to its entries to decide; absent when there are none. Only proposals the person may decide are counted (not one they are on, nor one on a closed plan, nor one back with its proposer) | Screen 1 |
| PP-39 | As a programmer the Day view opens at the shows | The Day view scrolls inside itself, so the spaces stay in view, and opens just above the plan's first block that day, or at 17:00 when nothing is placed | PP-03 |
| PP-40 | As a programmer I see why somebody named on a proposal is not among its people | Under People, for whoever may read the proposal: "Maya Goldberg was named on the proposal but has no account with that email address yet" for each person named with an address no account has, or "... but has not yet confirmed that email address on their account" where an account has it unverified. The applicant is left out, being on the entry already. There is no Invite: core offers modules no invitation to send | PP-09 |
| PP-41 | As a proposer I find my proposals in one place | My entries' links to a proposal carry where they came from, so the response page's back link returns there ("Back"); My forms leaves out a call response once it has its entry, and its count on My account does too | Screen 12 |

- **As built.** The stage is read in the same statement as the entries (`server/call-stage.ts`): the response named by the entry's `source_ref`, while sent, and the stage's name in the version it answered. The plan page's call comes from forms' `slotForms`, which now also returns each placement's `opensAt` and `closesAt`; the overview gains `proposals` and `toDecide`. The home card is `programme-planning.to-decide` on `core.home-card` and `core.count`, read from `GET /api/programme-planning/to-decide`. The call's slot sets forms' new `listedByHost`, so My forms marks a call response with an entry `elsewhere` and leaves it out.

## UI/UX pass 3: the festival call (6 December 2026)

Matt approved these from the third UI and UX pass (proposals P1 and P2 of the festival and companies review).

| Id | Story | Done when |
| --- | --- | --- |
| PP-42 | As a festival act, I say which company or society I am applying for | The festival call template asks an optional "Company or society" (key `company`, after the title); the season's call does not. Programme planning answers Companies' `companies.entry-company` point with that answer for an entry from the call, read from the response when Companies asks. No event carries the name (events carry no free text) |
| PP-43 | As an act whose entry was accepted, I go from My entries to my visit | An accepted entry under My entries shows the links other modules give through the new code point `programme-planning.entry-links`; Companies gives "Manage your visit" to the entry's engagement for a live contact of its company. A contributor that fails gives no link rather than failing the page |
