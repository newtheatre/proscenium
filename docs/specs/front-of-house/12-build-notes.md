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

## Screens after the interface review (ui-review proposals, approved 6 December 2026)

- **One solid button for a lead not yet arrived.** On the Tonight board "I'm here" is the only solid button until it is pressed; the next timing ("Open the house") shows beside it in the soft style and becomes solid once the lead has arrived. Recording a timing still does not check anyone in.
- **Figures link to their source.** A figure whose contribution answers with `to` is a link covering its whole tile, named "{label}: {value}" for a screen reader, with an arrow beside the label. Box office's In, Unpaid and Inside lead to the door; the bar's takings to its sales.
- **"Mark arrived" is soft.** On People each waiting person's "Mark arrived" keeps its full live-mode size in the soft style, so a list of ten is not ten solid buttons and the "not arrived" flags stand out.
- **A crew call's refusal sits above its tabs.** A refused Open, Close or Archive (and a refused save on Details or Questions) shows in the record's notice band, whichever tab is open; the primary button spins while the move is sent. The Details tab is its own component, `FrontOfHouseCrewCallDetails`.
