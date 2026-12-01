# 12. Build notes

What was built differs from, or adds to, the parts above in the ways listed here, newest last.

## Under 18s on the rota (FH-56, FH-57, ruling R3-25, 1 December 2026)

- **Where.** The performance rota (`GET /api/front-of-house/performances/{id}/rota`) adds `underEighteen: true` to a person core says is under 18 on the shift's date (the theatre's date of its call time), and `lateFinish: "HH:MM"` when `core.under-18.latest-finish` is set and the shift ends after that time on that date. The keys are left out otherwise, and for any viewer without `front-of-house.shift.manage` on the performance. The page shows them as "Under 18" and "Finishes after HH:MM" beside the person's state.
- **Not shown** on the rota grid, exports, the sign-in sheet, the Tonight board or a volunteer's view of a shift.
- **Nothing is stored** (`server/under-18.ts` reads core's `ageStatuses` each time), so no migration.
- **Not built: a warning for an under 18 on a duty that sells alcohol.** A duty has no column saying it sells alcohol, so this needs a migration (a flag on `front_of_house_duties`) or a link to the bar's outlets. Until then, the bar's own banner (BAR-62) reminds a seller under 18 at the moment of sale.
