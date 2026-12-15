# 10. As built

Where the build departs from, or is narrower than, parts 1 to 9. The build is the reference from here on.

## Gate (SP-01 to SP-04), 24 November 2026

- **The clash write.** `layers/spaces/server/bookings.ts`. A confirmed booking is one `INSERT ... SELECT` from the purpose's row (which copies the tier in the same statement) carrying `bookableFree`: no Confirmed booking of the bookable overlaps, and for a space core's `assertSpaceFree`, for a resource core's new `assertNoVenueClosure(homeVenueId)`. Confirming a request and moving a booking carry the same predicate. The guard after each is the kit's `expect(1)`, refusing `spaces.clash`.
- **Performances.** `assertSpaceFree` is core's predicate as agreed, so a performance blocks a booking only in a space marked exclusive, the default. Core's turnaround is not added around performances for bookings.
- **State moves.** One `moveBooking` writes every move: an update naming the states it may come from (`MOVES` in `layers/spaces/shared/states.ts`), its history row and its event, in the caller's unit. A move the table does not allow is refused `spaces.booking.wrong-state` before anything is written.
- **Opening hours** past midnight need a second row, as specified; the table refuses `closes_at` after `24:00`.
- **`spaces.calendar.day-ends`** runs to 23:59, not 24:00: the kit's time kind stops at 23:59.
- **Audience** `members` in part 6 is the kit's `signed-in`.
- **Cascades.** The kit's references take no `ON DELETE`, so removing a bookable's hours or purpose rows is done by the code that archives it, not by the database.
- **Abilities** are declared with the first route that needs them, as the conformance check requires; the gate declares only `spaces.settings.manage`.
- **Occupancy.** Spaces lists the support module `occupancy` under `requires` (R3-03, Matt 2026-11-23); see the Occupancy section below.

Proof runs P-1 to P-5 and P-7 are integration tests in `layers/spaces/tests/integration/gate.test.ts`, run in workerd against local D1 with every attempt fired at once. P-6 (a series saved whole or not at all) is in `series.test.ts`. P-1 to P-6 all passed on a deployed D1 on 1 December 2026 (part 8), where P-2's pass condition was corrected: bookings arriving in random order leave a maximal set, between 17 and 25 of them, not always 25.

## Setup (SP-05 to SP-10, SP-12), 24 November 2026

- **Addresses.** The set-up screens are tabs of the module in Admin, reached from the console through the cog, as every module's set-up is: Rooms and resources at `/admin/modules/spaces/bookables` (a bookable at `/admin/modules/spaces/bookables/<id>`) and Purposes at `/admin/modules/spaces/purposes`. Settings are the kit's page at `/admin/modules/spaces`. Part 5's console addresses for these three are not used. The record resolver points a bookable and a purpose at these addresses.
- **Starting purposes (SP-07).** No theatre type is stored when a site is set up, so purposes are not made when the module is switched on. The Purposes screen, while there are none, offers part 6's three lists side by side, each showing what it would make, and "Use this list" makes it in one statement that writes nothing once any purpose exists (`spaces.purposes.started`). Each starting purpose has a fixed slug (`maintenance`, `technical`, `rehearsal`, `audition`, `workshop`, `meeting`, `social`, `hire`) that other modules may look for.
- **A space's control** is set from core's managed flag when it is made bookable, and follows `core.space.managed-changed`; an external contact is cleared when the theatre takes the space on. Only a resource's control is chosen on its Details tab.
- **Archiving (SP-12).** Until the change-and-priority slice brings rule L4's set-wise cancellation, archiving a bookable is refused while it has a Requested or Confirmed booking still to end (`spaces.bookable.has-bookings`, remedy: pause it). When core archives a space or a venue, the listener archives its bookables and announces `spaces.bookable.archived`; cancelling their bookings joins L1 and L2 in that slice.
- **Get your theatre ready.** Two steps, "Choose which spaces can be booked" (done once a bookable is active) and "Check the purposes list" (done once a purpose is active), both optional as part 5 says; from #1350 to 10 December 2026 they were required (week review ruling 17).
- **Hours.** A day's openings may not overlap (`spaces.hours.overlap`) and each closes after it opens on the same day (`spaces.hours.backwards`); a closing of 00:00 on the screen is stored as `24:00`. The week is drawn from the day `spaces.calendar.week-starts` names.
- **Purposes in a room (SP-09)** keep only rows that differ from the default: allowed and following the purpose is no row.
- **Not yet.** Requirements (rule P13) are stored on bookables and purposes but not edited on screen until the booking slice, where they are checked. The People tab and the "nobody can decide" health check (SP-13), and the role presets of part 6, come with the approval slice, once `spaces.booking.decide` and the booking abilities are declared: a role preset is offered once, so it must not ship with half its abilities.

Integration tests: `layers/spaces/tests/integration/setup.test.ts`.

## Booking (SP-14 to SP-18, SP-22 to SP-24), 24 November 2026

- **Addresses.** Members book from Members > Room bookings: the calendar at `/members/spaces`, Book a room at `/members/spaces/book`, My bookings at `/members/spaces/bookings` and a booking at `/members/spaces/bookings/<id>`. The navigation entry needs `spaces.calendar.view`. The same booking page opens in the console at `/console/spaces/bookings/<id>` (component `SpacesBookingRecord`, unlisted navigation entry `spaces.booking-page` matching `/console/spaces/bookings`, for holders of `spaces.booking.view` or `spaces.booking.decide`), so an approver who is not a member, or any approver while the members' area is off, can open a request; the API still checks the booking itself.
- **Who may book.** `core.member` carries no abilities of its own, so a theatre gives members the calendar and booking by mapping `core.member` to `spaces.calendar.view` and `spaces.booking.request` (on every bookable, or on chosen ones). Nothing is mapped on switching the module on.
- **The calendar's rooms** come with the calendar: `GET /api/spaces/calendar?from=&to=&bookables=` takes operating days (`YYYY-MM-DD`, at most 31) and answers the bookables the person may see with what they may do in each, and the items in the window. `GET /api/spaces/bookables` stays the set-up list. Performances and closures are drawn with a double edge, the person's own requests dashed, others' requests only for those who may decide them (K3), and others' bookings only as far as `spaces.calendar.show-details` allows (K2).
- **The check as one types (SP-16).** `POST /api/spaces/bookings/check` runs every rule without writing and answers the outcome, the rule and its reason, what is in the way (named as K2 allows) and the nearest free time of the same length on the same day; the form offers to take it. An end at or before the start is read as past midnight.
- **Staff purposes (P2)** are offered to people who may manage bookings in at least one room, and accepted only in rooms where they may. Booking on someone's behalf, the staff purpose is judged on the person booking, not the person it is for; P11 now says so (ruled 1 December 2026).
- **Overrides (P10).** A holder of `spaces.booking.override` is offered the reason box only when the check is refused by P5 to P9; the reason is stored on the booking and the audit records how many rules were set aside.
- **Changing and cancelling (X1, X4, X5).** The booker may change the title, notes and head count until the booking ends, cancel a confirmed booking (inside `spaces.bookings.cancel-notice` it is a late cancellation), or withdraw a request. Staff cancelling someone else's booking must give a note, which is sent to the booker. A booking made by another module is changed there.
- **Sweeps and reminders.** Every 15 minutes confirmed bookings past their end become Completed and requests past their start Expired, set-wise; reminders go once, `spaces.reminders.before` ahead, under the members' notification topic Room booking reminders.
- **Staff screens.** The requests queue and decisions follow in the approval slice (below).

Integration tests: `layers/spaces/tests/integration/booking.test.ts`.

## Approval (SP-25 to SP-28, SP-31, SP-11, SP-30, SP-13), 24 November 2026

- **Requests** is a console page at `/console/spaces/requests` (navigation entry under Spaces, with a count of requests the person may decide). Each row shows the time, room, purpose, booker, when it was asked, badges (starts soon, clashes with other requests, booked elsewhere or owner asked, how many dates of a series wait), the notes and the booker's no-shows and late cancellations in 90 days. Confirm and Decline open one dialog; a decline needs a note, an external room's confirm needs the owner's reference. Selecting several to confirm at once, the day strip, and "would bump" come with the series and priority slices.
- **Deciding (A2, A4).** `spaces.booking.decide` acts on the booking and refuses its owner, so nobody decides their own request; the queue still lists it, greyed. Confirming runs the clash predicate again; a time taken since leaves the request Requested and answers `spaces.clash`.
- **External rooms (E2).** "Mark as asked" records an `external-placed` event once (`spaces.booking.already-asked` after); the reference is stored in `external_ref`.
- **Messages.** A new request tells everyone who may decide it (a listener on `spaces.booking.requested`, after the request is saved), never the booker. The booker is told of a confirm or a decline (`spaces.request-confirmed`, `spaces.request-declined`; with no note, a fixed sentence stands in) and of a request that lapsed (`spaces.request-expired`, from the sweep). `spaces.remind-approvers` runs daily at 09:00 and sends each approver one `spaces.requests-waiting` message a day while requests they may decide have waited longer than `spaces.requests.remind-after`. Since 6 December 2026 (the optimisation pass), the day's `spaces.requests-waiting` messages go as one set.
- **Who can decide (SP-13).** A People tab on each room lists who may decide and who may manage its bookings, and counts who may book it. The health check `spaces.no-approver` fails while an active room has nobody to decide.
- **Role presets.** `technical-manager` (view, decide, manage bookings and set up rooms) and `committee-member` (view every booking) are offered when the module is first switched on; a theatre's own role of the same key is kept. Part 6's `administrator` holdings and `small-venue`'s `front-of-house-manager` holding are left to the theatre, since presets are keyed by role and front of house already offers its manager.

Integration tests: `layers/spaces/tests/integration/approval.test.ts`.

## Series (SP-20, SP-21, SP-29), 24 November 2026

- **Making one (R1, R2, R4, R5).** Book a room has a Repeat box, offered only when the purpose may repeat: how often (every day, every week or every other week on chosen weekdays, or every month on the same weekday of the same week), and an end on a date or after a number of times. `POST /api/spaces/series/check` lists every date with its own outcome and reason, under the same rules as one booking; the form shows them as a list, a refused date carries Leave out, and the button reads "Book 9 of 10" (or "Request 9 of 10"). `POST /api/spaces/series` writes the series and every date not left out in one unit: one insert reads them all from one parameter, each row with the clash predicate, and the guard after it refuses the whole series (`spaces.series.clashes`) unless every one was written. The form then checks again, so the list shows what was taken.
- **Limits.** At most `spaces.series.max-occurrences` dates (`spaces.series.too-many`); a purpose with may repeat off refuses (`spaces.series.no-repeat`); a series whose dates would overlap one another refuses (`spaces.series.overlaps-itself`). The purpose's how-far-ahead limit applies to each date.
- **The clock (R3).** Each date starts at the same wall-clock time in the theatre's zone, worked out on calendar dates. A start the clocks skip refuses that date alone (`spaces.series.no-such-time`), and the booker leaves it out.
- **A series is one request (A7, SP-29).** If any date needs a decision the whole series is sent as Requested; approvers are told once, of the first date. The requests page shows a series once, with how many dates wait, and its dialog decides them all at once (`POST /api/spaces/series/<id>/confirm` or `/decline`), or only that date when unticked. A room booked elsewhere is decided date by date, since each needs the owner's reference. Confirming the series runs the clash predicate on every date; one taken refuses all.
- **Cancelling (R6, R7).** A booking in a series offers Cancel this date, Cancel this and later dates, and Cancel every date to come (`POST /api/spaces/series/<id>/cancel` with `from`, or without it). Past dates never change, requests still waiting are withdrawn rather than cancelled, and cancelling every date ends the series. Staff cancelling someone else's dates give a note, as for one booking (X5), and the booker is sent one `spaces.booking-cancelled` naming the first and last date cancelled (1 December 2026, from the lane B review).
- **Changing (R6), 1 December 2026.** A booking in a series also offers Change this date's time or room (the single move below), Change this and later dates, and Change every date to come. The dialog takes a room and a start and end time; each date keeps its own day. `POST /api/spaces/series/<id>/change/check` lists every date in scope at its new time with its own outcome under the same rules as one booking (R3 and R4 again, with the date's own time left out), and a refused date carries Leave out; a date left out keeps its time. `POST /api/spaces/series/<id>/change` moves every date kept or none: requests still waiting and confirmed dates needing no decision move in place, set-wise, the confirmed ones carrying the clash predicate (`spaces.clash` refuses all). A confirmed date that needs a decision at its new time keeps its time and is asked for again as a request in the same series that replaces it (X3), so the series is decided at once; confirming it cancels the old dates first in the same unit, and declining it leaves them, and the series, as they were. One change waits at a time (`spaces.booking.change-waiting`). The series row takes the new room and time only when every live date moved; otherwise the dates carry their own times, as a date moved alone does. Approvers are told once, of the first date waiting.

Integration tests: `layers/spaces/tests/integration/series.test.ts`; unit tests: `layers/spaces/tests/unit/series.test.ts`.

## Occupancy (R3-03, rule C1a), 24 November 2026

- **Needs occupancy.** `requires: ['occupancy']`, so the occupancy view is on whenever room bookings are, and Admin > Modules lists Room bookings under occupancy's "Needed by".
- **What Spaces reports.** A contribution to `core.space-busy` (`room-bookings`) gives each Confirmed booking of a space's bookable, kind `room-booking`, always yielding. Its label follows K2: the title to the booker, to holders of `spaces.booking.view` on the room and when `spaces.calendar.show-details` is `full`; the purpose's name when it is `purpose`; nothing for `busy` and for a reader of null. Resources take no space and are not reported.
- **Other modules' uses (C1a).** `server/uses.ts` reads `core.space-busy` leaving out Spaces' own contribution. A use is a fourth blocker for a space (`kind: 'use'`, never named on the form: "In use for something else"); the check refuses with C1 and offers the nearest free time around it. Confirming a request, one or a whole series, reads the uses again just before the write and refuses `spaces.clash` if one now overlaps. A use cannot sit on the write's statement, so a use reported between that read and the write is not caught; the module taking the space asks `isSpaceFree` itself, which sees the bookings.
- **The calendar** draws uses in the room's column with a double edge, labelled as the reporting module allows, or "In use".

Integration tests: `layers/spaces/tests/integration/occupancy.test.ts`; the occupancy module's own test now expects Room bookings among the modules that need it.

## Changes, no-shows and erasure (SP-19, SP-35, SP-36), 24 November 2026

- **Moving a booking (X2, X3).** A Confirmed booking not yet started offers "Change time or room" to its booker and to holders of `spaces.booking.manage`: a dialog with the room, day and times and the same live check as Book a room, leaving the booking's own time out (`replaces` on `POST /api/spaces/bookings/check`). `POST /api/spaces/bookings/<id>/move` runs every rule from P1 against the new time with the booking's purpose, production and booker. With no decision needed it moves in one statement carrying the clash condition; otherwise it makes a request with `replaces_id`, and the booking keeps its time. Confirming that request cancels the old booking first, in the same unit, so its time is free for the new one; declining it, or letting it lapse, loses nothing. One change waits at a time (`spaces.booking.change-waiting`). A date of a series can be moved on its own, and later dates or all of them together (above).
- **What people see.** The booking shows "A change to ... is waiting for a decision" with a link; the request shows the booking it would replace; the requests page marks it "Moves an existing booking".
- **No-shows (X6).** On a Completed booking, holders of `spaces.booking.manage` mark or clear a no-show for 14 days after it ends (`POST /api/spaces/bookings/<id>/no-show`), each once; it feeds the booker's record in the requests queue and nothing else.
- **Erasure (SP-36).** A `core.erasure-handler` contribution cancels the erased person's future Confirmed bookings and withdraws their open requests, set-wise, before the registry anonymises `booked_for` and redacts the free text. Past bookings keep their time, room and purpose. The data download needs nothing from Spaces: the registry finds bookings by `booked_for`.

Integration tests: `layers/spaces/tests/integration/change.test.ts`.

## When other things change (SP-33, SP-34; rules L1, L2, L4, B4), 24 November 2026

- **Performances (L1).** Spaces listens to `core.performance.scheduled`, `.rescheduled` and `.moved`. Confirmed bookings ahead in the performance's space that overlap it become Bumped with reason `performance`; requests that overlap are Declined with a standard note.
- **Closures (L2).** On `core.closure.created` for a blocking closure, the same with reason `closure`, for space bookables in the closure's spaces and resources kept at its venue (or anywhere, for the whole theatre's). The scope is core's new statement fragment `closureSpaces(closureId)`, with `closureSpaceIds(closureId)` as its read; both are exported from core's services. A public holiday or a closure that does not block performances does nothing.
- **Rooms taken away (L4).** When a space or venue is archived its bookables are archived and bookings ahead Cancelled with reason `bookable-removed`; requests are Declined. Archiving a bookable directly still waits until nothing is booked ahead.
- **Set-wise (I-33).** Each displacement reads the bookings in the way by a predicate on the statement, never a list of ids from the event; then one guarded update per state, one insert of history rows, one set of events and one set of messages. Past `core.units.set-rows-limit` the soonest are done and the job `spaces.clear-window` (bulk lane) repeats until none is left.
- **Telling people (B4).** A bumped booker gets `spaces.booking-bumped` with the reason, who to contact (`spaces.bumping.contact`, else "the theatre") and a Book again button to the request form; a cancelled one `spaces.booking-cancelled`; a declined request `spaces.request-declined`. Book again opens the form filled from the booking (below, 30 November).
- **Seeing it first (SP-34).** A `core.change-impact` contribution counts the bookings a rescheduled or moved performance would move aside and the requests it would decline, and, for a space the theatre stops running, the bookings that will need placing with the owner (C6). Core shows these lines on its confirmation. Scheduling a new performance and creating a closure have no confirmation step in core yet, so those counts are not shown.

Integration tests: `layers/spaces/tests/integration/displace.test.ts`.

## Priority bumping by request (SP-32; rules C5, B1 to B3, B5), 24 November 2026

- **Asking (C5).** `checkRequest` reads each confirmed booking in the way with its purpose's `can_be_bumped`. When every blocker is a booking of a strictly lower tier (a larger number) that may be bumped, `spaces.bumping.enabled` is on and each starts at least `spaces.bumping.notice` ahead, the outcome is `request` with `bumps: true` and the blockers listed, whatever the purpose's approval says. An equal tier (B5), a purpose that may not be bumped, bumping switched off, or a performance, closure or other module's use in the way is refused `spaces.clash` as before.
- **Inside the notice (B3).** The same clash inside the notice is refused `spaces.bump.notice` (rule `B3`); a holder of `spaces.booking.override` who gives a reason passes it, and `B3` is listed in `overridden`. Book a room and the move dialog show the reason box for it as for P5 to P9.
- **Deciding (B2).** `decideConfirm` on a request with `bumps` reads the blockers again: if any can no longer be bumped it refuses `spaces.bump.not-now` and writes nothing; if the notice has run out since, it refuses `spaces.bump.notice` unless the decider holds `spaces.booking.override` and gives a reason (stored on the request if it had none, and audited). Otherwise one update moves the bookings in the way to Bumped with reason `higher-tier` and `bumped_by_id` set to the request, by predicate, guarded on the count read, before the request is confirmed in the same unit. Each booker gets `spaces.booking-bumped`.
- **Requests screen.** A request that bumps carries a "Moves n bookings aside" badge, and its Confirm dialog lists each booking in the way with its booker before asking once. The queue row's `bumps` lists them as they stand now.
- **Series.** A date of a series that would bump is refused `spaces.series.would-bump`: bumping is for one booking at a time.

## Bookable kit (SP-49 to SP-52), 28 November 2026

- **The origin (SP-49).** `spaces_bookables.origin` holds another module's record reference, unique where set. `POST /api/spaces/bookables` with `{ origin: { type, id }, approvalNote }` asks the origin to describe the record and writes a resource with its name, home venue and requirements, refused `spaces.origin.unusable` while it cannot be booked, `spaces.origin.bookable` when it already is or a resource has its name, and `spaces.origin.not-found` when no module answers. Admin > Spaces > Rooms and resources opened with `?origin=type:id` shows the offer (`SpacesOriginOffer`), read through `GET /api/spaces/origins`.
- **The point (SP-50).** `spaces.resource-origin`, a code point. `getBookable` loads the origin's test with the bookable, and `bookableFree` adds it, so a single booking, a series and a move all carry it. An origin whose module is off adds nothing.
- **The diary (SP-51).** Spaces contributes `inventory.diary`: no Confirmed booking of the item's bookable overlaps the window. Requests do not hold kit.
- **Withdrawn (SP-52).** The listener `follow-origin` on `inventory.item.withdrawn` displaces with the new reason `origin-removed` (bookings ahead cancelled, requests declined, bookers told as for `bookable-removed`), then pauses the bookable, or archives it for a disposed item when nothing is under way or left for `spaces.clear-window`. The `core.record-check` on `inventory.item` says whether the item is bookable and links to it, or to the offer.

Integration tests: `layers/inventory/tests/integration/bookable-kit.test.ts`.

## Bookings another module owns (SP-37; part 4, "Bookings made by another module"), 29 November 2026

- **Services.** `layers/spaces/server/services.ts` now exists, so a module that lists `spaces` in `requires` imports it as `#modules/spaces`: `checkRequest`, `getBooking`, `bookingsOfOrigin(origin)` (its requested and confirmed bookings, newest first), `requestBookingOfOrigin(unit, actor, input)`, `changeBookingOfOrigin(unit, actor, input)` and `cancelBookingsOfOrigin(unit, origin, actor)`. Each writes in the caller's unit, so the caller's record and the booking are saved together or not at all.
- **Asking.** `requestBooking` takes an `origin` and stores it. The caller chooses `booked_for` and the purpose; every rule applies as for anyone.
- **Changing.** `changeBookingOfOrigin` takes the whole request again. The same room, time and purpose only takes the new title. Otherwise a request still waiting for an older slot is withdrawn (reason `origin-removed`), and a Confirmed booking moves as X2 and X3 have it: at once where no decision is needed, else a request with `replaces_id` and the origin, the old booking keeping its time until that is confirmed. With nothing live it is asked for afresh. **Departure:** the spec's signature passes only the changes; the whole request is passed so a lost booking can be asked for again.
- **Giving up.** `cancelBookingsOfOrigin` cancels Confirmed bookings not yet ended and withdraws requests, each with reason `origin-removed`, one guarded move per booking (an origin holds one or two).
- **Refusals.** A refusal from the rules now carries the nearest free time in its detail (`nearestStartsAt`, `nearestEndsAt`) where there is one, for this route and for moving a booking (`refuseVerdict`).
- **Moving by staff.** A request that replaces a booking with an origin keeps the origin, so the owner can follow it.

Integration tests: `layers/rehearsals/tests/integration/gate.test.ts` (Rehearsals' gate, G-1 to G-6, is Spaces' I-24 and I-25 from the caller's side).

## Hire bookings for Companies (Companies' CO-14), 30 November 2026

- **The contribution.** Spaces contributes `companies.hire-source` (it now `uses` Companies), so a hire engagement can be linked to the room bookings it is for. Companies keeps the link; Spaces keeps the booking and is not changed by it, so it is still edited and cancelled here.
- **What it offers.** A booking can be linked while it is requested or confirmed and still to end, by someone who may manage it (`spaces.booking.manage`). Its place is the space's name from core, or the resource's own name.
- **The way back (`spaces.booking-link`).** Spaces declares a point for what another module holds a booking for. The booking's page (`GET /api/spaces/bookings/<id>` now answers `booking.links`) shows each in a line; one already agreed, such as a confirmed hire, is a warning, and the move and cancel dialogs repeat it. On core's change confirmation, a performance rescheduled or moved over agreed bookings, or a space no longer run, names up to three and counts the rest, from the first 200 bookings it would move aside. The booker reads their own wording ("Moving or cancelling it changes what was agreed"), since for a hire they are often its contact. The type is `shared/booking-link.ts`, used by the point and the screens. Nothing is refused. The staff cancel dialog is now its own component, `SpacesCancelBooking`.

## Requirements on screen and Book again (rules P13 and B4), 30 November 2026

- **Who may book (P13).** A room's Details tab and the purpose window gain "Who may book": a multiple choice over what the switched-on modules can judge about a person (Training's courses, roles, Governance's posts, Membership and so on; not the access scheme, which is about seats). The two read routes answer `requirementChoices` from the kit's new `requirements.choices(stored, offer)`, with labels for references already stored, so one whose module is now off is still named and kept. The choice is the kit's `FieldRequirements`. Booking already checked these; now an administrator can set them without the API.
- **Book again (B4).** `spaces.booking-bumped` carries the booking moved aside, and its button opens `/members/spaces/book?again=<id>`: the form reads that booking (the booker may) and fills in the purpose, production, room, title, attendees and notes, leaving the day and times to choose.

Integration tests: `layers/spaces/tests/integration/setup.test.ts` (requirements), `layers/spaces/tests/integration/bumping.test.ts` (the booking on the message).

## Room use for Reports (REP-24), 30 November 2026

- **`roomUse({ spaceIds, from, to, by })`** from `#modules/spaces`, for Spaces' room figures and the Room use report. It returns one row per space asked for, in the order asked. With `by: 'day'` or `'month'` there is one row per operating day (`YYYY-MM-DD`, the day starting at `core.locale.day-start`) or month (`YYYY-MM`) of the window, each clipped to it. The window may be of any length; at most 30 spaces per call.
- **Room figures for Reports (REP-24)**: `spaces.time-open`, `spaces.time-booked` and the ratio `spaces.room-use`, read with `spaces.report.view`, by space, venue, operating day, month or committee year, and the ready-made Room use report. The technical manager and committee member presets hold `spaces.report.view`. Booked time is not clipped to opening hours, so room use can pass 100% for a room booked out of hours. They are Spaces' own rather than core's `core.room-use`, as core never reads an optional module. See `layers/spaces/tests/integration/room-use-figures.test.ts`.
- **Hours open** (`openSeconds`) are the room bookable's weekly opening hours laid over the window's dates in the theatre's zone, less every core closure that reaches the space (the theatre's, its venue's or its own). An always-open room counts every hour. A space with no room bookable answers null, so the report says "not bookable" rather than nought.
- **Hours booked** (`bookedSeconds`) are Confirmed and Completed bookings of that bookable, clipped to the window, so a no-show still counts. Requested, cancelled and other closed bookings are left out. Performances are core's own figure; rule C1 keeps a booking off a performance, so the two add up without counting twice.
- **No actor and no labels.** It is figures only; the reading ability is the figure's (`spaces.report.view`). `listBookings` as the spec names it is not built; this read is what Reports needed from it.

Integration tests: `layers/spaces/tests/integration/room-use.test.ts`.

## Names and story trace (documentation check), 1 December 2026

A documentation check compared the names in parts 5 and 6 with the build. The build is the reference.

- **Notification types.** `spaces.booking.cancelled-by-staff` is `spaces.booking-cancelled`; `spaces.booking.reminder` is `spaces.booking-reminder`; `spaces.request.new` is `spaces.request-new`; `spaces.request.waiting` is `spaces.requests-waiting`. `spaces.booking.made-for-you` and `spaces.series.summary` were not built. The other types are `spaces.booking-bumped` and `spaces.request-confirmed`, `-declined` and `-expired`.
- **Counts.** `spaces.requests-open` (part 6) is `spaces.requests-waiting`.
- **Guards.** There is no `core.delete-guard`. Core's spaces are archived, not deleted, and Spaces refuses to archive a bookable with bookings still to come (`spaces.bookable.has-bookings`).
- **Form slots.** `spaces.booking-request` was not built; a request has a purpose and a note.
- **Refusal codes.** `spaces.rule` is a family: each rule refuses with its own code under `spaces.request.` (such as `spaces.request.past` and `spaces.request.off-slot`) and names the rule. `spaces.too-late` is `spaces.request.past`. A booking inside the minimum notice is refused `spaces.request.short-notice` (rule P7) unless a holder of `spaces.booking.override` gives a reason. `spaces.clash` and `spaces.not-bookable` are as written.

SP-02 (a confirmed booking is mine alone) was built under "Gate (SP-01 to SP-04)" above, and is tested in `gate.test.ts` (P-1 and P-2).

## The sweep: suspended bookers and spent series (rule L7; part 3, "Sweeps and reminders"), 1 December 2026

A review of the sweep found two things it did not do. Both are now built in `sweepBookings` (`layers/spaces/server/changes.ts`), which `spaces.sweep-bookings` runs every 15 minutes.

- **A suspended booker (L7).** Requests still to come whose booker's account is suspended become Withdrawn, set-wise, with no actor and history detail `{"reason":"booker-suspended"}`. The booking's `closed_reason` stays empty, since adding a reason would need a migration. Their Confirmed bookings stay as they are.
- **A spent series.** A series with no Requested or Confirmed date still to end becomes Ended, in the same unit, after the dates closed by that run. A series is not a record, so this is not audited, as when a series is cancelled.

- **A booker with no standing (L7, as ruled on 1 December 2026).** While the members' area is on, a request still to come is Withdrawn when its booker asked for it themselves (`requested_by` is the booker), no other module owns it (no origin), and core's `standingOf` gives the booker no standing now. Standing is read once for each booker in a run. History detail is `{"reason":"booker-no-standing"}`, and the booker is told (`spaces.request-withdrawn`). A request staff or a module made for someone is left alone, since that person may never have had a standing (a hire contact, say). Core records no moment when a standing ends, so the sweep cannot tell "lost" from "never had"; the self-made rule stands in for it.
- **Flagged for staff.** A booking still to come whose booker is suspended or holds no standing carries `bookerFlag` (`suspended` or `no-standing`) on `GET /api/spaces/bookings/<id>` for someone who may manage it, shown as a warning on the booking's page, and on each row of the requests queue as a badge. It is worked out when read (`server/booker.ts`), so nothing is stored. Confirmed bookings stay until staff decide.

Integration tests: `booking.test.ts` ("withdraws a suspended booker's open requests", "withdraws a request its booker made once they hold no standing") and `series.test.ts` ("the sweep ends a spent series").

## Console and Admin screens after the UI review, 6 December 2026

- **Requests.** Each row's Confirm is a soft button, so the queue has no competing solid buttons, and Confirm and Decline name the request to a screen reader. The empty queue says what waits there.
- **Rooms and resources.** Lists sit flush in their cards. A bookable space's row is its link, with no menu repeating it; an archived one keeps Open in its menu. With no spaces and no resources, only the empty state shows. The add dialog (`SpacesNewBookableDialog`) has Cancel.
- **A bookable's page.** The details form (`SpacesBookableDetails`) and the opening hours (`SpacesBookableHours`, over `shared/hours.ts`) are components with their own refusals; a refusal to pause or archive shows above the tabs. The midnight note shows only while hours are being set.
- **Purposes.** Each tier's list sits flush in its card. The purpose form puts its limits under a "Limits and rules" heading and has Cancel (a page of its own since 6 December, below).

## Screens after the UI pass, 5 December 2026

- **Deciding where the request is read.** `GET /api/spaces/bookings/<id>` also answers `decide`: true when the booking is Requested and the viewer may decide it (never its booker, A2). The booking's page then offers Confirm as its main action and Decline beside it, in the same dialog as the requests queue (`SpacesDecideDialog`), so a request opened from the console home card or the queue can be finished on its own page. Each row of the queue now opens its booking.
- **Console home.** A card (`spaces.requests`, for `spaces.booking.decide`) says how many requests wait, counted as the console's Requests entry, and lists the three that start soonest.
- **Calendar.** In the Day view each room has a Book link that opens Book a room with that room and day filled in. Rooms come before resources such as a piano or a van.
- **Book a room.** The submit button is never disabled; a missing or short title, and anything else missing, is said beside its field when the person presses it, and a refused booking is explained by the server's refusal as before.
- **A room's opening hours** read as words on its page ("09:00 to 23:00, every day") when every open day keeps the same hours, else "Varies by day".
- **Times on one day** name the day once everywhere (`useDates().range(…, 'dateTime')`): "Tue, 8 Dec 2026, 17:00 to 18:30".

## Members' screens after the UI review, 6 December 2026

- **Calendar.** The week view starts on the theatre's first day of the week (`core.organisation.week-start`), as the programme calendar does, rather than always on Monday.
- **Book a room** groups its fields under three headings: what it is for (purpose, production, title), where and when (room, times, repeat, the live check), and more details (booking for, head count, notes). The room and production lists can be searched. The live check also lists what is in the way in the move dialog. "Book again" reads the old booking through the page's own load, so the server and the browser draw the same form.
- **A booking's page** shows what the whole booking must hear (a change waiting, a linked hire, the decision note, a flagged booker, a refusal) above the tabs, whichever is open. Its History tab is a timeline. Changing the details is its own dialog (`SpacesBookingDetailsDialog`).
- **My bookings** shows each state as a status badge with a shape as well as a colour, under underlined tabs.

## Deciding from the message and in one tap (Matt's rulings on UI/UX pass 3), 6 December 2026

- **Messages open the booking.** `spaces.request-new` (to the people who may decide) and `spaces.request-confirmed` (to the booker) carry a `booking` variable, and their button opens the booking, where the request can be decided or the booking read: the approver's message opens it in the console (`/console/spaces/bookings/<id>`), as do the Booking requests rows and the console home card, and the booker's opens it on the members' side (`/members/spaces/bookings/<id>`). A series confirmed at once opens its first date. The confirmed message's button says "See the booking".
- **One-tap Confirm with Undo (rule A4).** A request that bumps nothing, is not a date of a series, replaces no booking, is for a room the theatre runs and that no other module owns is "plain": the queue's row says so (`plain`). Confirm on a plain request, in the queue or on its page, confirms at once and shows "Confirmed. Ann will be told shortly, unless you undo it." with Undo for ten seconds; everything else still opens the dialog. "Confirm with a note" in the booking page's menu opens the dialog for a plain request too.
- **The booker hears once the Undo has passed.** A plain confirm queues `spaces.tell-confirmed` 90 seconds on; it sends `spaces.request-confirmed` only if the booking is still Confirmed by that same decision. Every other confirm tells the booker at once, as before.
- **The Undo.** `POST /api/spaces/bookings/<id>/undo-confirm` (`spaces.booking.decide` on the booking) puts a plain confirm back to Requested: one conditional update that needs the booking Confirmed, decided by the person undoing it in the last minute, and not yet started; it clears the decider, the time and the note. A history row `requested` with detail `{"undone":"confirmed"}` and an audit entry record it, and `spaces.booking.requested` is announced again (the approvers are not told twice: the message is keyed by the booking). Too late, or someone else's confirm, refuses `spaces.booking.undo-too-late`; a confirm that was not plain refuses `spaces.booking.not-undoable`. This is the one way back from Confirmed, and only as the Undo.
- **Counts count a series once (rule A7).** The console's Requests count and the home card's figure (`spaces.requests-waiting`), the home card's three soonest, and the daily `spaces.requests-waiting` reminder each count a series once, however many of its dates wait.

Integration tests: `approval.test.ts` ("undoes a plain confirm before the booker is told…", and the confirm, outside-room and new-request tests, which check where each message leads) and `series.test.ts` ("sends a whole series for a decision…", which counts the series once). Unit tests: `deciding.test.ts`.

## The UI review's proposals (Matt's approval), 6 December 2026

- **Requests in groups by how soon they lapse.** The queue is three cards, each left out when empty: "Starts within the notice" (the server's `urgent`, a start inside `spaces.requests.remind-after`), "This week" (a start before the end of the theatre's week, `core.organisation.week-start`) and "Later". Each keeps soonest first, and a row no longer carries a "Starts soon" badge, since its group says so. The home card still marks urgent ones. Grouping is `byUrgency` in `app/utils/requests.ts`; each row is `SpacesRequestRow`.
- **"What happened".** A booking's tab of its events is named "What happened", so it is not taken for the header's History button (the audit trail). Its address (`?tab=history`) is unchanged.
- **Moving can always be pressed.** Change time or room (`SpacesMoveBooking`) and changing a series' dates (`SpacesMoveSeries`) no longer disable their button. A move that changes nothing, a series with dates that cannot move or with every date left out, says why beside the button; a single move the live check refuses is sent, and the server's refusal says why, as on Book a room.

Tests: unit `request-groups.test.ts`; browser `spaces-requests.spec.ts`.

## A purpose as a page (the UI review's proposal, Matt's approval), 6 December 2026

- **A purpose's page.** Purposes' "Add a purpose" opens `/admin/modules/spaces/purposes/new`, and a row's Edit opens `/admin/modules/spaces/purposes/<id>`, in place of the dialog: the fields (`SpacesPurposeForm`) under two headings, "What it is and who decides" and "Limits and rules", with Save and Cancel; saving returns to Purposes. Below the form, an existing purpose lists the rooms and resources that take it (every one not archived whose Purposes tab does not turn it off), each with its own approval when it has one, "Paused" when paused, and a link to that room's Purposes tab.
- **`GET /api/spaces/purposes/<id>`** (`spaces.purpose.manage`) answers `{ purpose, fallbacks, requirementChoices, rooms }`, where each room is `{ bookableId, name, kind, state, here }`; an unknown id refuses `spaces.purpose.not-found` (404). The list's answer is unchanged; its limits now come from the same `purposeFallbacks()`.

Tests: integration `setup.test.ts` ("reads one purpose for its own page…"); browser `spaces-purposes.spec.ts`.

