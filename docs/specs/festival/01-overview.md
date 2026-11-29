# Festival: module specification

Nov 23, 2026 · @Matthew Adcock

## Overview

Festival is a small switchable module, id `festival`, that changes how one season looks and runs when that season is a festival. It owns seven tables and no money. Everything an audience books, a steward scans or a crew member works stays an ordinary core production and performance, so Box office, Front of house, the bar and incidents work unchanged on a festival day.

The third round split the map's festival idea in two (map doc, Overview, "The third round of specifications"). Programme planning plans every season, festival or not: the call, the unplaced tray, the scheduling board, clashes and publishing. Festival is only what a festival season adds on top:

| Festival owns | It leans on |
| --- | --- |
| Marking a season as a festival: its days, its timetable columns, its public wording, when its timetable goes public | Core seasons, spaces and operating days |
| The public timetable: day tabs, a grid on desktop, a list on a phone, now and next, filters | Core performances; Festival-ready changes (collections, drop-in performances, line-ups); core's booking actions for "how to get in" |
| My plan: starring events, clash warnings, starred events in core's personal calendar feed (C-70), a notice when a starred event changes | Identity accounts; the browser for people not signed in |
| The festival's public calendar feed | Core performances |
| Venue-day sheets: one page per space per festival day, live and printable | Contributions from Front of house, Box office, Companies and Productions through its own point |
| Exhibitions and their works: a record per work with an image slot, shown on a drop-in production | Core files; the gallery plan, which owns photos *of* events |
| Attendance views: inside now against capacity, and attendance by day, venue, collection and event | Box office's door headcount and admissions (Festival-ready changes) |
| A festival control screen in Live mode: every venue at once | All of the above |

It does **not** own the performer or contact view (Companies, which Festival adds one panel to), crew rotas, sign-up questions or T-shirt and meal counts (Front of house, through Festival-ready changes), the door counter itself (Box office), collections, line-ups or drop-in performances (core), or photos and videos of events (the gallery plan and core's video link).

## Ids this spec uses

Module id `festival`; table prefix `festival_`; story prefix **FE**. The map proposed FE-01 to FE-10. FE-05, FE-06 and FE-07 (board, warnings, publishing) moved to Programme planning, and FE-08 (performer view) to Companies; those four numbers are withdrawn here and not reused. New stories continue from FE-11. Id prefixes `fvl`, `fft`, `exh`, `exw` and `fdn` were checked against Foundations' index on 23 November 2026 and against the prefixes in the built code on `next`; none is taken.

## Decisions this spec assumes

Matt decided tab 9's questions 1 to 7 as recommended on 24 November 2026, so these stand as decisions. StuFF's facts (question 9) are recorded there too, so nothing is open.

- A festival is a way of running a season, not a second product (map doc, Decisions for Matt, recommended yes).
- Collections live in core and a production stays in one season (map doc; core ruling C2 kept).
- Public festival pages live at `/festival/<season-slug>`, and the season's own page redirects there while it is a festival. A festival-only organisation can instead make the whole site the festival with the setting festival.site.shape (question 1, option D, off by default).
- Staff screens keep the platform's words; only public pages and public notices use festival wording (map doc, Festivals tab, section 1).

## The parts

| Part | Holds |
| --- | --- |
| 1. Scope | In and out, what Festival assumes of other modules, a glossary of fourteen words |
| 2. Data model | Seven tables, four id prefixes (fft withdrawn for C-70) |
| 3. States and rules | A festival's and a work's life cycles; 47 numbered rules for the timetable, the festival site, My plan, works, sheets and attendance, with flow charts |
| 4. Interface | Three points declared, twenty contributions (two more proposed for the festival site), three events announced and five heard, one job and three tasks |
| 5. Screens | Twenty-two screens, five of them only on a festival site, with wireframes of the timetable on a phone and a laptop and of the festival site's front page |
| 6. Settings and abilities | Twelve settings, nine abilities, no new preset role |
| 7. Stories | 34 stories: 12 gate (StuFF runs on it), 17 first release, 5 later |
| 8. Test plan | 43 named cases |
| 9. Questions for Matt | Nine: seven decided as recommended, one routed to Festival-ready changes, StuFF's facts answered |
| Sources | Everything read, and what was agreed with other threads |
