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
