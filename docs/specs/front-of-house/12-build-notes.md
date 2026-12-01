# 12. Build notes

What was built differs from, or adds to, the parts above in the ways listed here, newest last.

## Under 18s on the rota (FH-56, FH-57, ruling R3-25, 1 December 2026)

- **Where.** The performance rota (`GET /api/front-of-house/performances/{id}/rota`) adds `underEighteen: true` to a person core says is under 18 on the shift's date (the theatre's date of its call time), and `lateFinish: "HH:MM"` when `core.under-18.latest-finish` is set and the shift ends after that time on that date. The keys are left out otherwise, and for any viewer without `front-of-house.shift.manage` on the performance. The page shows them as "Under 18" and "Finishes after HH:MM" beside the person's state.
- **Not shown** on the rota grid, exports, the sign-in sheet, the Tonight board or a volunteer's view of a shift.
- **Nothing is stored** (`server/under-18.ts` reads core's `ageStatuses` each time), so no migration.

## Duties that sell alcohol (FH-58, 1 December 2026)

- **A flag on the duty.** `front_of_house_duties.sells_alcohol` (migration `front-of-house-alcohol-duty`), set by "This duty sells alcohol" on the duty form and sent as `sellsAlcohol`. Existing duties start unmarked.
- **On the rota.** For the same viewers as FH-56, an under 18 on a shift of such a duty carries `alcohol: true`, shown as "Duty sells alcohol". It never blocks: Licensing Act 2003, s153, allows an under 18 to sell alcohol when each sale is approved, and the bar's banner (BAR-62) reminds them of that at the till.
