# 1. Scope

Festival adds a presentation and a way of running the days to one season. It plans nothing and sells nothing.

## In scope

1. **Festival seasons.** Marking a core season as a festival (one festival per season, at most). Its festival days, which are operating days inside the season's dates. Its timetable columns (which spaces appear, in what order, with a short label and a colour). When the public timetable opens. Its public wording. A festival map image and an information text for visitors.
2. **The public timetable.** A festival home page; a page per day with a grid (spaces across, time down) on a wide screen and a list by start time on a phone; now and next; filters by category, collection, space, access features, how to get in, and timed or drop-in; an event panel with the line-up and how to get in. Drop-in performances are drawn as a band across their opening hours.
3. **My plan.** Starring an event; the plan kept on the account when signed in, on the device otherwise, and merged on sign-in; clash warnings between starred timed events, including not enough time to move between venues; a private calendar feed; a notice when a starred event moves or is cancelled.
4. **Calendar feeds.** A public feed of the whole festival and a private one per person's plan.
5. **Public wording.** On public pages and public notices for a festival season's productions, the platform's words production, performance and season are replaced by the festival's words (by default event, performance and festival), through core's `core.public-wording` point.
6. **Venue-day sheets.** A page per space per festival day: running order with times, line-ups, drop-in opening hours, and sections contributed by other modules (crew on shift, door counts, get-ins and calls, tech notes). Live, printable, and with free-text notes for that day handed from one venue manager to the next.
7. **Exhibitions and works.** An exhibition is a drop-in production with a list of works. Each work has a title, artist, medium, size, year, description, an optional price and sale state, a hanging location and one image in its own file slot. Works are shown on the production's public page and as a printable label sheet and price list.
8. **Attendance views.** A live control screen showing every space at once (on now, inside against capacity, next start), and a console page of attendance by day, space, collection and event, read from Box office's door headcount. Figures contributed to `core.measure` and a ready-made funder return to `reports.report`.
9. **One panel for Companies.** "Festival information" on a festival act's engagement page.

## Out of scope

| Thing | Owner |
| --- | --- |
| Calls for acts, review, the unplaced tray, the scheduling board, clashes while placing, publishing a season's plan, telling acts their slots | Programme planning (spec 1) |
| The performer or contact view, guest places, agreements, settlements, get-in and get-out calls, the audience source for "all performers on Saturday" | Companies (spec 3) |
| Collections, line-ups, drop-in (`shape`) performances, the video link, programme import, Microsoft sign-in, `core.public-wording` itself | Core, via Festival-ready changes (spec 15) |
| The door counter and its taps, admissions, walk-ups | Box office, via Festival-ready changes (BO-73) |
| Crew rota grid, sign-up questions, T-shirt and meal counts | Front of house, via Festival-ready changes |
| Photos and video of performances, public photo submissions, press albums | The gallery plan and core's video link |
| Saving, scheduling and exporting reports | Reports (spec 12) |
| Ticketing, reservations, prices, passes | Box office, unchanged |
| Selling a work of art | Not in the platform. A work shows a price and who to contact; the sale happens between buyer and artist, or through a Box office product a theatre sets up itself (question 6) |
| A separate festival product, site or domain | Rejected by the map: a festival is a way of running a season |

## What Festival assumes of other modules

| Module | Assumes | Kind |
| --- | --- | --- |
| Core | Seasons, productions, performances, venues, spaces, operating days (04:00 rollover), files and file slots, notifications, `bookingActions` for how to get in, accounts and the account scope | requires |
| Core (spec 15) | `core_performances.shape` timed or drop-in (C-62); collections and `listCollections`, `collectionsFor` (C-60); `lineUpsFor` (C-61); the `core.public-wording` point (C-67) | requires, once built |
| Box office | `festival.headcount` (wrapping headcountFor, BO-73), `festival.told-elsewhere` and `festival.sheet-section` (BO-74) | uses |
| Front of house | Contributes crew on shift to `festival.sheet-section` (FH-52) | uses |
| Companies | Declares `companies.engagement-panel`; contributes `companies.calls` to `festival.sheet-section` | uses |
| Programme planning | Announces `programme-planning.plan.published` | uses |
| Reports | Declares `reports.report`; core declares `core.measure` | uses |
| Productions | May contribute tech notes to `festival.sheet-section` (not asked yet) | uses |

Under `uses` a module may not call another module's services (Foundations, module manifest), so each link above is a point the other module contributes to, or an event Festival hears. Festival therefore runs with only core switched on: a theatre with no box office still gets a timetable and My plan, and the attendance views say there are no counts.

## Glossary

Words this module owns. Staff screens use them; public screens may use the festival's wording instead.

| Word | Means | Not |
| --- | --- | --- |
| Festival | A season marked as a festival, with its own days, timetable and wording | A separate product or a second kind of season |
| Festival day | One operating day of the festival, inside the season's dates, with an optional label ("Opening night") | A calendar date: a day runs 04:00 to 04:00 like every show night |
| Timetable | The public view of a festival's performances, by day and space | The scheduling board, which is Programme planning's |
| Column | A space shown on the timetable, with its short label, colour and order | A venue: a column is always one space |
| Now and next | For each column, what is on now and what starts within the next window |  |
| My plan | The events a person has starred for one festival | A booking or a reservation: starring holds no place |
| Star | To add an event to My plan |  |
| Clash | Two starred timed events that overlap, or leave less than the travel time between two venues | Programme planning's clash, which is between performances while placing |
| Venue-day sheet | The page for one space on one festival day | Front of house's Tonight, which is one performance |
| Day note | Free text written on a venue-day sheet for that space and day | A night report note |
| Exhibition | A drop-in production that has works | A gallery album |
| Work | One piece in an exhibition, with its own image | A gallery photo: a work's image is the work itself and its rights stay with the artist |
| Control | The Live screen that shows every column at once |  |
| Festival wording | The public words that replace production, performance and season | A translation: the catalogue keys stay the same |
