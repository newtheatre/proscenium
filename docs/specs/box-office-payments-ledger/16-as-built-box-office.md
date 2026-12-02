# Box office as built

A documentation check on 1 December 2026 compared the names in parts 3 to 7 with the build. Where they differ for Box office, the build is the reference, and the differences are below. Payments and Finance are in [15-as-built-payments.md](15-as-built-payments.md), promotions in [14-promotions.md](14-promotions.md) and VAT in [12-vat-report.md](12-vat-report.md).

## Behaviour that differs from parts 1 to 9

Written on 1 December 2026, from the build and the rulings made while it was built. The build is the reference.

- **The last seat (part 4, claims).** A basket's claims are one batch. It first releases lapsed claims lazily, then runs one guarded update per pool (`capacity - claimed >= n`, refusing `box-office.capacity.not-enough` or `.sold-out`), then inserts the claims set-wise (`server/capacity.ts`). A trigger keeps `claimed` equal to the live claims, and the pool's CHECK is the backstop. Proof: [11-proof-last-seat-on-d1.md](11-proof-last-seat-on-d1.md).
- **Orders start as baskets.** Every order is inserted as `basket` and moved on in the same batch, so one trigger guards every way in. Holds of kind `payment` are ended only by Payments, through the settlement handler, never by Box office's sweep.
- **Prices.** A performance's own price row outranks the production-wide one in force at the same moment. A performance's row that `inherits` hands the price back to the production (`server/prices.ts`). Prices can be scheduled with `effective_from`, and a ticket type and a price each carry a channel (`all`, `desk` or `online`).
- **Changing tickets keeps the hold (BO-11).** Change tickets sends the basket being replaced with its token (`replaces`). The new basket keeps that basket's expiry and its one extension, and the old basket is let go in the same batch, before the new seats are claimed, so the buyer's own held seats are free for the new choice (Box office review, C6). A wrong token, or a basket that has lapsed, carries nothing, and the new choice is held afresh.
- **Reservations confirmed by email (R-1).** The confirmation link is a random token stored hashed on the basket (`confirm_token_hash`), with the address and name it was asked for. The account is made when the link is pressed, and a bad or spent link gets one 404 answer. There are no sealed tokens.
- **Releasing unpaid reservations (R-6).** Part 4 leaves `box-office.reservations.release-before` unset, so nothing would release on its own. As built, it defaults to 10 minutes before the start (Matt, 18 November 2026: 30 minutes is when the foyer opens). A performance can set its own `release_minutes`; one order can be marked to keep; and the door list has "Release unpaid no-shows". A released booking stays on the door list as Released and can be found at the till. "Seat them again" takes free seats only.
- **Reserving from the till (BO-34).** "Reserve to pay later" sends the till's codes and promotions picked with the sale (`desk/reserve`'s `pricing`), and the reservation is priced as the till priced it: automatic offers, typed codes and staff promotions come off, and their uses are taken when the reservation is written, as a sale's are (Box office review, C2). A phone reservation therefore gets the same offers as the till sale it came from.
- **Amending and splitting at the till.** A reservation can be amended just before paying (more, fewer or other tickets: `amendReservation` in `server/desk.ts`). It can also be split so members of a group pay separately (Matt, 17 November 2026). The split makes a new order with `split_from_id`; the lines are copied as new lines and the old ones become `exchanged`, with the claims released and claimed again in one batch. Amending holds a ticket that needs a requirement to the same check as a desk sale, and keeps what met it on the line, so the holder limit counts it and the door can check it again; a ticket changed to a type with no requirement is met by nothing. Adding seats is refused while sales are paused or closed, as a new desk sale is. When only the booking fee would be left to pay, the fee comes off, so the reservation can be confirmed with nothing to pay. Paying for a reservation whose amount has changed quotes both figures.
- **Exchanges** keep each line's ticket type, line by line.
- **Complimentary tickets.** `box-office.comps.needs-approval` (on by default) is not in part 7. When it is off, asking issues the tickets at once with `decided_by` empty, since the table forbids deciding one's own request.
- **The door.** A ticket whose type needs a requirement is checked again at entry, as part 5 says. Staff may admit anyway with a reason from the vocabulary `box-office.override-reason`; the scan records `admitted_by_override`. "Not on their own order" is read through the account scope (R-34), so an order made under an account merged into theirs is their own. Admit by name stamps the tickets and writes their scan rows in one statement each, so a group of any size goes in at once. It checks each ticket again as a scan does (ruling 6, 2 December 2026): a ticket not met is left out, written as `requirement_not_met` and offered Admit anyway on the door scanner; the booking's other tickets go in first, so a not-met ticket is named only when the number asked for needs it. A source that is off or failing admits and marks the scan unchecked, and so does an admission by name made offline. The console's door list names a ticket left out and links to the door scanner for Admit anyway. A reservation not yet paid for shows a Not paid banner with what is owed, and nobody on it is admitted.
- **Refunds after recognition.** A refund, or a fee kept, debits deferred ticket income only as far as that performance still has some deferred. The rest comes off ticket income, which the daily task has already recognised (`server/cancel.ts`), so deferred income never goes below nothing.
- **Buyer cancellations** exist but are off by default (`box-office.cancellations.by-buyer`).
- **Importing from another system** (`server/importing.ts`). Each booking is checked again and written in a unit of its own, in `box-office.import-bookings` jobs. The passes in the file are issued before those jobs are queued, each in a unit of its own, so a file of any number of passes fits the unit's statement limit; one refused as it is written is reported with its reason and the rest are issued. A pass or booking already here is left alone, so the same file may be imported again.

## Names

- **Points not built.**
  - `box-office.checkout-consent`: checkout asks no consent questions. Mailing list sign-up is Communications' own, on its public pages.
  - `box-office.ticket-delivery`: tickets go by email only. The QR codes are in the email and on the order's page.
- **Tonight.** There is no `core.tonight-tile`. Box office gives its figures through `core.tonight-figure` and `front-of-house.tonight-figure` (sold, unpaid, in, inside, to come, left), and `core.home-figure` (sales, seats). The door is a `core.quick-action`, `box-office.door`.
- **Events.**
  - Not built: `box-office.performance.sold-out` and `.available-again`. The public booking button reads availability when the page is asked (`core.booking-action`), so it needs no event.
  - Not built: `box-office.ticket.admitted`. Admissions are scan rows, counted by the measures `box-office.admitted` and `box-office.headcount-in`.
  - The events announced are `box-office.performance.opened` and `.paused`; `box-office.order.reserved`, `.confirmed`, `.expired`, `.exchanged` and `.cancelled`; `box-office.comp-request.requested` and `.decided`; `box-office.headcount.full`; and `box-office.waitlist-entry.offered` and `.lapsed`.
- **Notification types.**
  - Not built: `box-office.reservation-reminder`, `box-office.ticket-reminder` (with its setting `box-office.tickets.reminder-before`) and `box-office.payment-not-completed`.
  - The core's changes to a performance send `box-office.performance-cancelled` and `box-office.performance-changed`. The latter covers both `box-office.performance-rescheduled` and `box-office.performance-moved`.
  - The types sent are `box-office.order-reserved` (and `-guest`), `box-office.reservation-confirm`, `box-office.reservation-released`, `box-office.order-confirmed` (and `-guest`), `box-office.order-exchanged`, `box-office.order-cancelled`, `box-office.pass-issued`, `box-office.pass-covered`, `box-office.guidance-added`, `box-office.waiting-list-joined`, `box-office.waiting-list-offer` and `box-office.on-the-night-switched-on`.
- **Tasks and jobs.**
  - Not built as tasks: `box-office.send-reservation-reminders`, `box-office.send-ticket-reminders` and `box-office.apply-retention`. `box-office.open-sales` runs every five minutes and puts on sale each draft whose `on_sale_at` has come, through the same checklist as the button; a draft still missing something stays a draft. Closing needs no task: `off_sale_at` (or the close-before time) is read whenever availability is asked. A performance put on sale by hand with a later `on_sale_at` is not open online until then: baskets are refused with `box-office.sales.not-yet`, the batch guard holds the time, the booking button says "not yet" with the time, and public availability reads as `draft`. As with `off_sale_at`, the time is for online sales only; the desk sells once the state is on sale. There are no reminders, as above. `box-office.sweep-holds` expires lapsed baskets, gives back ended staff holds and moves the waiting list on.
  - Not built as a job: `box-office.send-tickets`. The tickets email is a transactional notification, queued in the confirming unit (`sendTickets` in `server/confirm.ts`).
  - The built tasks are `box-office.sweep-holds`, `box-office.recognise-income` and `box-office.release-reservations`. The built jobs are `box-office.cancel-order` and `box-office.import-bookings`.
- **Audience sources.** There is no `box-office.booked-recently`. The sources are `box-office.ticket-holders-of-performance`, `box-office.ticket-holders-of-production` and `box-office.waiting-list-of-performance`.
- **Settings.**
  - `box-office.retention` (part 6) is a settings group. Its built settings are `box-office.retention.holds` and `box-office.retention.waiting-list`.
  - Not built: `box-office.retention.orders` and `.baskets`. Orders are kept as the accounting records they are, and abandoned baskets are swept with holds.
  - Not built: `box-office.retention.comp-requests`.
  - Not built: `box-office.reservations.remind-before`, `box-office.tickets.reminder-before`, `box-office.scanning.offline`, `box-office.scanning.names-on-device`, `box-office.scanning.result-sound`, `box-office.checkout.ask-phone` and `box-office.checkout.ask-access`. The live door always keeps its offline copy, which holds each booking by name for the door list (BO-41, `server/door-offline.ts`), and it plays no sound. Checkout asks for an email and a name. Access needs are asked through the core's access scheme, not at checkout.
- **Abilities.**
  - Not built: `box-office.order.reserve`, `.resend` and `.export`. Reserving at the desk needs `box-office.order.sell` on the performance. Resending tickets needs `box-office.order.view`. The sales export needs `box-office.report.export`.
  - `box-office.promo.manage` is Promotions' `promotions.promotion.manage` (see [14-promotions.md](14-promotions.md)).
  - `box-office.plan.manage`: seating layouts are managed with `box-office.pricing.manage`.
  - `box-office.order.view-access-note` was not built. The purpose is `box-office.on-the-night`, agreed when applying and read by whoever leads that night (BO-19, part 5).
- **Vocabularies.** `box-office.door-reason` is `box-office.override-reason`, the reasons for admitting anyway. Box office also declares `box-office.comp-reason`.
- **Tables.**
  - `box_office_seating_plans`, `box_office_plan_seats` and `box_office_performance_seats`: allocated seating is not built. A layout is `box_office_seating_layouts`, used by a run through `box_office_run_layouts`.
  - `box_office_promo_codes` and `box_office_promo_redemptions` are Promotions' `promotions_codes` and `promotions_redemptions`.
- **Ledger accounts.**
  - There is no `box-office.donation-income`. A gift made with a booking is a checkout extra (`payments.checkout-extra`), posted by Fundraising.
  - There is no `box-office.pass-liability`. Passes post to an income account, `box-office.pass-income` (`server/pass-sales.ts`, `server/pass-covers.ts`), not to a liability.
- **The access scheme's companions.** Part 5 names a value `core.access-scheme.companions`. The companion allowance is a ticket type of kind `companion` (or one that needs a paid ticket) beside the requirement `core.access-scheme`.

## Screen parts

The three largest selling screens are split into parts that share one composable each, handed to the parts by injection.

- **The till's tickets panel** (`BoxOfficeTillPanel.vue`) holds the sale and what it says to the till. The walk-up counter is `useTillCounter` with `BoxOfficeTillCounter` and `BoxOfficeTillNaming`; passes are `useTillPasses`; a booking found is `useTillFound` with `BoxOfficeTillFind`, `BoxOfficeTillFound`, `BoxOfficeTillFoundLine` and `BoxOfficeTillComp`; what was just sold is `useTillSold` with `BoxOfficeTillSold`; and reserving to pay later is `BoxOfficeTillReserve`.
- **Choose tickets** (`BoxOfficeChooseTickets.vue`) holds the hold. Its choices, references, passes and promo code are `useChooseTickets`, shown by `BoxOfficeChooseBand`, `BoxOfficeChooseReferences` and `BoxOfficeChooseCodes`.
- **Check and pay** (`BoxOfficeCheckout.vue`) holds the countdown and the form. Paying, reserving and asking whether a payment settled are `useCheckout`; the parts are `BoxOfficeCheckoutSummary`, `BoxOfficeCheckoutDetails` and `BoxOfficeCheckoutDone`.

## Stories with no earlier trace

These first-release stories were built, but no code, commit or note cited their ids.

| Story | Where it is built | Tested in |
| --- | --- | --- |
| BO-16 Tickets by email | `sendTickets` in `server/confirm.ts`: the `box-office.order-confirmed` email with a QR code per ticket and the order's link | `checkout.test.ts`, `desk.test.ts` ("emails the tickets…") |
| BO-21 A payment still being checked | Check and pay (`useCheckout.ts`) waits and asks again; the seats stay held while the intent waits | `checkout.test.ts` ("asks the provider at once when the buyer has just paid…") |
| BO-22 Manage my booking | The order's link (`orders/link`), resend, and the buyer's cancel, off by default (`box-office.cancellations.by-buyer`) | `mine.test.ts` ("opens a booking for its signed-in owner by its id… and lets them cancel it"), `cancel.test.ts` ("stops at the cut-off…") |
| BO-23 My tickets | `server/mine.ts`, through the account scope. A guest's order belongs to the account found by its address (`findOrCreateAccount` in `server/checkout.ts`) | `mine.test.ts` |
| BO-31 Cash at the desk | Payments' till: amount handed over, change, the session's expected cash | `practice.test.ts` ("…cash with change, and cashes up"), Payments' `night.test.ts` |
| BO-32 The reader does not answer | Payments: check again, cancel, or attest the reader's result under the seller's name (`server/attest.ts`) | Payments' `sumup.test.ts`, `abandon.test.ts` |
| BO-33 Find an order at the desk | `findOrders` in `server/desk.ts`: reference, desk code, ticket code or pass, and by name through `findAccounts`; resend from the order | `desk.test.ts` ("finds a buyer by name in the till's box…") |
| BO-41 Offline at the door | `server/door-offline.ts`, `door/offline.get` and `.post` | `door.test.ts` ("takes admissions made offline at the device's time, once…") |
| BO-42 Admit by name | The door list, `door.ts` | `door.test.ts` ("admits by name from the list, as many as asked…") |
| BO-43 How many are in | `server/headcount.ts`; the door's count | `door.test.ts` ("counts who is in for the live door…") |
| BO-44 Scan on shift without a role | The door's routes name the performance, so a mapping of `box-office.ticket.admit` to `front-of-house.on-shift` admits to tonight's only | `on-shift-reach.test.ts` ("admits to the performance being worked and to no other") |
| BO-78 VAT in the money figures | `gross`, `refunds` and `net` count what buyers paid, VAT included; `net-of-vat` leaves the VAT out. Box office's accounts hold money net of VAT, so `server/measures.ts` adds back the VAT Finance's `performanceTotals` reports beside it | `vat.test.ts` ("counts VAT in gross, refunds and net, and leaves it out of net of VAT") |
