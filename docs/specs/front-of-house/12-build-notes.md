# 12. Build notes

What was built differs from, or adds to, the parts above in the ways listed here, newest last.

## Under 18s on the rota (FH-56, FH-57, ruling R3-25, 1 December 2026)

- **Where.** The performance rota (`GET /api/front-of-house/performances/{id}/rota`) adds `underEighteen: true` to a person core says is under 18 on the shift's date (the theatre's date of its call time), and `lateFinish: "HH:MM"` when `core.under-18.latest-finish` is set and the shift ends after that time on that date. The keys are left out otherwise, and for any viewer without `front-of-house.shift.manage` on the performance. The page shows them as "Under 18" and "Finishes after HH:MM" beside the person's state.
- **Not shown** on the rota grid, exports, the sign-in sheet, the Tonight board or a volunteer's view of a shift.
- **Nothing is stored** (`server/under-18.ts` reads core's `ageStatuses` each time), so no migration.

## Duties that sell alcohol (FH-58, 1 December 2026)

- **A flag on the duty.** `front_of_house_duties.sells_alcohol` (migration `front-of-house-alcohol-duty`), set by "This duty sells alcohol" on the duty form and sent as `sellsAlcohol`. Existing duties start unmarked.
- **On the rota.** For the same viewers as FH-56, an under 18 on a shift of such a duty carries `alcohol: true`, shown as "Duty sells alcohol". It never blocks: Licensing Act 2003, s153, allows an under 18 to sell alcohol when each sale is approved, and the bar's banner (BAR-62) reminds them of that at the till.

## The on-shift bar (FH-18, UI-05, 1 December 2026)

- **The contribution.** `core.on-shift-bar` from `server/contributions/core.on-shift-bar/on-shift.ts` reads the same `onShift()` as the `front-of-house.on-shift` fact, so the bar shows exactly while the fact holds: "You're on shift: {duty} for {title}, called for {call}" (call time in the theatre's zone), with "Open Tonight" to `/live/front-of-house/<performance>`, until just after the window closes.
- **Core's part.** The viewer description carries the first contribution's bar as `onShift`; `OnShiftBar` draws it above the header in the public and members' layouts and asks for the viewer again when `until` passes, so the bar and Tonight in the account menu go together. Sign-in with no page to return to lands on that address.
- **Tests.** `tests/integration/on-shift-bar.test.ts`: absent one minute before the window, present inside it, absent one minute after, each agreeing with the fact; absent for someone with standing abilities and no shift, and for a visitor.

## A reinstated performance (review ruling A, 1 December 2026)

- **Shifts come back as drafts.** The listener `reinstate-shifts` on `core.performance.scheduled` with `reinstated: true` sets the performance's shifts that were cancelled with it (`cancelled_reason` empty) back to `draft` with no places taken, in one statement. A shift a manager cancelled with a reason stays cancelled. Before this, a reinstated performance could never be staffed for those duties: the unique index on performance and duty still held the cancelled shift.

## The volunteer hours export (FH-34, 1 December 2026)

- **Written by the kit.** `hoursCsv` writes through the kit's `csvFile`: CRLF line ends, and a name a spreadsheet would run as a formula is written as text.

## Checklists on a page of their own (ui-review proposal, approved 6 December 2026)

- **Where.** Admin › Checklists (`/admin/modules/front-of-house/checklists`) lists the checklists; each row opens its own page (`…/checklists/<id>`), and "Add checklist" opens `…/checklists/new`. The form used to sit in a window over the list; it has a name, three pickers and any number of items, so it is a page (interface.md: a panel holds up to six fields).
- **What did not change.** The routes, the fields and their words, archiving from the row's menu with Undo, and Restore on the archived list. The page reads the same list the list page reads, so no new route. An archived checklist has no page: it is restored first.
- **Leaving.** Leaving with changes asks once (`useLeaveGuard`); `checklistChanged` compares what would be sent, so an untouched new checklist leaves without asking.

## Screens after the interface review (ui-review proposals, approved 6 December 2026)

- **One solid button for a lead not yet arrived.** On the Tonight board "I'm here" is the only solid button until it is pressed; the next timing ("Open the house") shows beside it in the soft style and becomes solid once the lead has arrived. Recording a timing checks in only the lead's own place, as part 3 "Arriving once" says, so "I'm here" goes away once a timing is recorded.
- **Figures link to their source.** A figure whose contribution answers with `to` is a link covering its whole tile, named "{label}: {value}" for a screen reader, with an arrow beside the label. Box office's In and Unpaid lead to the door (Inside is a figure of the console hub, not of this board); the bar's takings to its sales.
- **"Mark arrived" is soft.** On People each waiting person's "Mark arrived" keeps its full live-mode size in the soft style, so a list of ten is not ten solid buttons and the "not arrived" flags stand out.
- **A crew call's refusal sits above its tabs.** A refused Open, Close or Archive (and a refused save on Details or Questions) shows in the record's notice band, whichever tab is open; the primary button spins while the move is sent. The Details tab is its own component, `FrontOfHouseCrewCallDetails`.

## Set-wise bulk routes (ui-review proposal, approved 6 December 2026)

The three bulk acts that the browser used to send one request at a time each send one request now, committed in one unit: either everything is written or nothing is, and volunteers hear about a publish once.

- **Publish for ticked performances** (Rota). `POST /api/front-of-house/performances/publish` with `{ performanceIds }` (at most 60, as for applying a template) publishes every draft shift of those performances, read in one statement, and answers `{ published, performances }`, counting the performances that had drafts. A performance with none is passed over.
- **Apply a template across venues** (the grid). `POST /api/front-of-house/batches/bulk` with the template, title, call and end times, crew call and sign-up, and `venues: [{ venueId, spaceId?, days }]` (each venue once, at most 20) makes a batch per venue. The batches are one set and their shifts another. It answers `{ batches: [{ batchId, venueId, shiftIds }], made }`. A refused venue (a space in another venue, a venue named twice as `front-of-house.batch.venues`) refuses the lot.
- **Add a shift in each cell** (the grid). `POST /api/front-of-house/shifts/bulk` with the title, places, sign-up, briefing and crew call they share, and `shifts: [{ venueId?, dutyId, callAt, endsAt }]` (at most 200), adds them as one set and answers `{ shiftIds }`. An archived duty or a shift ending before its call refuses the lot.
- **The old routes stay.** `POST /performances/{id}/shifts/publish`, `POST /batches` and `POST /shifts` answer as before; `POST /batches` now goes through the same code as the bulk route with one venue.
- **A crew call names its sign-up form's place** (10 December 2026). The slot `front-of-house.crew-call` says `named: true`, so Forms names the place by the crew call's name, through the crew call's record resolver: "Sign-up questions for a crew call: Get-in crew" in the Forms list, the builder and on the answering page (form builder, part 17).
