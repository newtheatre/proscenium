# 7. Stories

Twenty-nine stories. Ids continue after the highest in each spec on `next` (C-59, ID-46, FH-47, BO-72; the form builder numbers later stories in its 500 series, highest FB-512). The map doc's placeholder BO-90 became BO-73 at Integration's request on 23 November 2026. C-65 is Programme planning's and C-70, the core calendar feed, was moved into this spec on 24 November 2026. Reports' remaining Box office figures are BO-76, written in the Reports spec. Releases follow the map doc's order: **Stage 2** (Training and Communications), **Stage 3** (festival essentials; gate: StuFF runs on it) and **Stage 4** (festival polish).

## Core

| Id | Story | Acceptance criteria | Release | Needs |
| --- | --- | --- | --- | --- |
| C-60 | As a programmer, I group productions into collections with their own page | Create, order, colour, publish, archive. A production joins several collections from a picker on its record. A season-bound collection refuses a production of another season (CL1). `/collections/<slug>` lists current then past members. Chips on production pages. `listCollections` and `collectionsFor` answer set-wise | Stage 3 | Foundations: `/collections` added to the reserved prefixes, with the served /seasons and /venues listed beside it |
| C-61 | As a programmer, I give a performance a line-up and credit people for one performance | Items added from a production search or by name, reordered by drag and by keyboard, with optional set time inside the performance (LU1) and length. A production at most once per line-up (LU2). Linked productions show "Also appearing in" once both are published (LU3). A credit for one performance, or for a line-up item, shows on that date only (LU4) and confers `core.production-team` (LU6). Unannounced items appear nowhere public | Stage 3 |  |
| C-62 | As a programmer, I make a drop-in performance with opening hours | Timed or drop-in chosen on a draft only (DI1). Drop-in hides doors and intervals, stays inside one operating day (DI2), and is guarded like any performance (DI3). Public pages, emails and the calendar feed word it as opening hours (DI4, DI5). It stays listed until it closes (DI6). Box office sells or reserves it unchanged | Stage 3 |  |
| C-63 | As an administrator, I import a programme from a spreadsheet or pretalx, with undo | A CSV or XLSX in the documented columns, or a pretalx schedule address. Rooms mapped to spaces, categories and tracks to terms or collections. Preview shows new, updated, refused by row, with clashes warned (IM3). Everything arrives draft (IM1). Applied by a bulk job in chunks; repeat safe. A second import of the same pretalx event updates by `external_ref` (IM2). Undo is refused once any ticket, shift or scan depends on what it made, and names them. No import is previewed, applied or undone while another is still applying or undoing, so a re-import after undo waits for the undo to finish | Stage 3 |  |
| C-64 | As a programmer, I add a livestream or recording that plays on the performance's page | `https://` only, with a kind, and only from a host switched on in core.video.player-hosts (VL1). Live shows from doors to end, recording from the end (VL2). An embedded player behind a click-to-play notice; nothing loads from the host before the click (VL3, VL4; Matt chose the player, 24 November 2026). Frames allowed only for switched-on hosts (VL5). Titled, keyboard reachable, never autoplays, with a "Watch on" link beneath. Cancelled performances show none. The player is core's shared component, which Training's lesson videos reuse. It takes a resolved source, { host, videoId } or { host: 'stream', signedToken }; the parser only turns stored addresses into { host, videoId }, and signed tokens are minted per viewer by the contributing module, never stored or parsed. While a Stream account is configured, Stream counts as switched on in core.video.player-hosts | Stage 4 |  |
| C-66 | As a module, I ask whether people are busy elsewhere at a time | `core.person-busy` declared; `personBusy` and `personsBusy` merge contributors, binding at most 90 ids per statement. Core's own entry covers credits on timed performances, firm when scheduled. Programme planning contributes its pencils, marked tentative; Availability contributes stated busy time (firm false, no reason) and arranged meetings (firm true). Every answer row carries source, the contributing module's id, so a caller can leave out its own. A switched-off contributor answers nothing. Answers never name anyone not asked about. Pending Matt: this may become a support module (no switch, on while anything that needs it is on), like occupancy under C-65 | Stage 3 |  |
| C-67 | As a festival, I give a season's public pages their own words | `core.public-wording` declared. Public production, performance and season pages, booking emails and the calendar feed for a season use the applying contributor's words. Staff screens never change. Two contributors for one season: first in manifest order, and a health warning | Stage 3 | Festival |
| C-68 | As a module, I create and change productions, performances and credits inside my own unit of work | `createProduction`, `createPerformance`, `movePerformance`, `schedulePerformances`, setProductionCompanyName (Companies), the line-up and credit services, as part 4. None commits. Each guard is on its statement. `schedulePerformances` reports refused ids with reasons and catches two drafts that clash with each other. Core's own routes are rewritten to use them, so there is one path | Stage 3 |  |
| C-69 | As a module, I add a section to a production's public page | `public-site.production-section` declared and rendered after credits, in `order`. `appliesTo` false renders nothing and costs one read at most. The same story declares public-site.venue-section, rendered on public-site's own /venues/\<slug> pages with the same contract keyed by venue, so Festival adds an "In this festival" section there rather than owning venue pages | Stage 4 | Festival (`festival.works`) |
| C-70 | As a person, I subscribe once to one calendar feed of everything I am on | Support module calendar-feed: no switch, on while any contributor is on, migrations always run (Matt, Q11). Point core.calendar-feed declared (part 4). One private address each, /calendar/\<token>.ics, shown on the account page, with Reset (CF1). Front of house's existing feed folds in: its tokens are copied so old addresses keep working (CF5). Contributors: Front of house shifts, Rehearsals calls, Training sessions, Festival starred events, Availability arranged meetings, Governance meetings. Every UID ends in the fixed site marker (CF3). Titles are public-safe (CF4). One failing contributor leaves the rest of the feed served | Stage 3 | Foundations: /calendar prefix and the support-module kind (C-65) |
| C-71 | As a module, I provide the site's front page while a condition holds | public-site.front-page declared: { id, component, appliesWhen() }. The first contributor that applies, in manifest order, renders /; none applying leaves the theatre's own front page. Two applying at once: the first wins and a health warning names both. appliesWhen is one cheap read, cached for the request | Stage 4 | Festival (festival site) |
| C-72 | As a module, I add entries to the site's menu and footer while a condition holds | public-site.menu declared: { id, order, entries(), footer(), appliesWhen() }. Applying contributors' entries come before the theatre's own menu items, in order; their footer lists sit beside the theatre's. Labels go through t(); an entry pointing at a disabled module's page is dropped. The theatre's own items never disappear | Stage 4 | Festival (festival site) |
| C-73 | As a module, I move production pages to another address while a condition holds | public-site.production-address declared: { id, base, appliesWhen() }, base a reserved prefix the contributor owns (for Festival, /events). While it applies, production pages answer at \<base>/\<slug>, and /shows/\<slug> and /whats-on/\<slug> redirect there with a temporary redirect, because the setting can change back. The canonical link, sitemap, emails and calendar feed use the live address. At most one contributor applies; a second gives a health warning and is ignored | Stage 4 | Festival (festival site); Foundations: /events prefix |
| C-75 | As a module, I add short billing lines to a production's public page | core.public-lines declared: read(productionId) returns { text, placement: 'under-title' \| 'credits' \| 'footer', order }\[\], public data only. The public production page draws each line in its placement, in order, as plain text (no markup). Distinct from C-69: lines are short billing text placed by the page; sections are whole blocks. A switched-off contributor adds nothing | With Productions' first release | Productions (licence billing, "by arrangement with", while a licence is secured) |

## Identity (inside core)

| Id | Story | Acceptance criteria | Release | Needs |
| --- | --- | --- | --- | --- |
| ID-47 | As a student, I sign in with my university Microsoft account | Microsoft offered when switched on with id and secret. Identity keyed `<tid>:<oid>` (MS1). Issuer and tenant checked (MS2). An address links to an existing account only with `xms_edov` true and a listed domain, else by email code (MS3). Managed domains per provider (MS4). A general OpenID Connect provider by discovery address (MS5) with its own label. Test sign-in on each provider card | Stage 3 |  |
| ID-48 | As a module, I ask a person to connect their Google or Microsoft calendar | A core service asks the provider already set on Identity's provider card for an extra calendar consent: Google calendar.freebusy, Microsoft Calendars.ReadBasic. One Microsoft app registration serves sign-in and calendars; the calendar scope is asked only on connect. It returns an encrypted refresh token, stored as in-app credentials are, with no Worker secret. The consent is a connection, never a sign-in: Google sign-in stays Workspace-only (0008) and a connected personal Google account signs nobody in. Disconnect revokes and deletes the token | With Availability's first release | ID-47 (Microsoft provider); Availability (calendar imports) |

## Forms

| Id | Story | Acceptance criteria | Release | Needs |
| --- | --- | --- | --- | --- |
| FB-512+ | As a programmer, an accepted submission becomes a draft production with its answers kept beside it | FB-512 as specified, now through `createProduction`, with running time, a collection and credits from a repeating group mapped in the action's `map`. The action run records the production as its made record | Stage 3 | C-68 |
| FB-513 | As a form author, I mark correct answers and points and set a pass mark | `answer` on choice, yes or no, number and short-text questions; `marking` on the version. Marking on the server only (MK1, MK2, MK3), stored as score, out of, passed. `addResponse` returns marking and accepts a pinned `versionId`; `slotFormVersion` reads one. No definition leaves the server except through `publicDefinition`, proved by a test. What the person sees follows `marking.show` (MK4). Needs `forms.form.mark` | Stage 2 |  |
| FB-514 | As a form author, I add a transition the system makes by itself when a condition holds | `who: 'system'` with `when`; taken on arrival in a stage, first match in definition order (AT2), recorded with no actor, actions run. Chains stop at five (AT3); a visible cycle refuses to publish. Marking operands usable in the condition | Stage 3 | FB-513 |
| FB-515 | As a form author, I start a quiz from a template | A shipped `quiz` template: one page of questions with answers and points, a pass mark, "show score and feedback", and a crew template `crew-sign-up` (T-shirt size, meal days, dietary need classed special) for FH-49 | Stage 2 (quiz), Stage 3 (crew) | FB-513 |

## Front of house

| Id | Story | Acceptance criteria | Release | Needs |
| --- | --- | --- | --- | --- |
| FH-48 | As a crew manager, I plan shifts that are not tied to a performance on a days-by-venues grid | Grid by day across and venue and duty down, filtered by crew call, venue, duty, unfilled. Apply a rota template to several days at once, making one batch with times that may cross midnight. Remove a batch: untaken shifts cancelled, taken ones listed. Shifts gain a space. Keyboard and right-click menus on cells. When Availability is on (a soft use), the grid and a manager's assign dialog show each volunteer's maybe, busy or unknown from availability.levels | Stage 3 |  |
| FH-49 | As a volunteer, I answer sign-up questions once per festival | A crew call with dates, optional season, a form in the slot `front-of-house.crew-call`, one response each. Sign-up to its shifts refused until answered (CC1) with a link; answers changeable until it closes (CC2). Shifts for the season's performances join the call automatically | Stage 3 | FB-515 (crew template) |
| FH-50 | As a crew manager, I see T-shirt and meal counts and tick off handouts | Earned per CC3, counted on demand (CC4). T-shirts by size: earned, handed, to hand. Meals by day and need, with small counts hidden. The live handouts page records once (HO1), undoes by reversal, warns when not yet earned (HO2). Names with dietary needs only under `crew-call.view-needs`, audited | Stage 3 | FH-49 |
| FH-51 | As Training, I count a shadowed shift as a step | Shadow places at sign-up (SH1, setting), not counted in the shift's places. The lead ticks Shadowed after check-in (SH2), never their own. `front-of-house.shadow.confirmed` announced; `front-of-house.shadowed-shift` contributed to `training.step-source` with `occurrences` | Stage 2 | Training (amended) |
| FH-52 | As another module, I see who is on shift | Live assignments contributed to `core.person-busy`, firm once confirmed. Crew on shift by space and day contributed to `festival.sheet-section` | Stage 3 (busy), Stage 4 (sheet) | C-66; Festival |
| FH-53 | As Productions, I hear when a timing is recorded | `front-of-house.timing.recorded` on record and on correction, ids and the time only | Later, with Productions | Productions |
| FH-54 | As Reports, I get each person's minutes and shifts worked | Contributions to core.person-measure (R3-27): front-of-house.minutes-worked and front-of-house.shifts-worked, rows { person, value }, combined by sum, from completed or confirmed assignments in the asked range. Each declares a privileged ability with audit 'read' and a purpose key; only Reports reads them. Person ids bound at most 90 per statement | With Reports' first release | Reports (core.person-measure) |

## Box office

| Id | Story | Acceptance criteria | Release | Needs |
| --- | --- | --- | --- | --- |
| BO-73 | As a steward, I count people in and out on the door | Count tab on the door for any performance. In with +1, +2, +4, +10; Out for drop-in or when the setting is on (HC3). Inside against capacity, warning from the set share and "Full" at capacity, never refusing (HC4). Undo within the window (HC5); older by `headcount.correct` with a reason. Offline taps queue on the device and are stored once (HC2). Night report shows admitted, walk-ups and peak inside. "Admitted" is tickets scanned at the door; "headcount" is people counted with the taps, ticketed or not. The two are shown side by side and never added together. If Matt agrees (Festival's question 8), an estimated total entered after the event lives here too, labelled as an estimate. `headcountFor` answers set-wise | Stage 3 |  |
| BO-74 | As a festival, I get Box office's door figures and know who it already tells | Contributions to `festival.headcount`, `festival.told-elsewhere`, `festival.sheet-section`, `core.measure` (`box-office.headcount-in`, `box-office.walk-ups`) and `core.tonight-figure` | Stage 3 (headcount, measure, told-elsewhere), Stage 4 (sheet) | Festival, Reports |

## Order of building

1. Stage 2: FB-513, FB-515 (quiz), FH-51, for Training.
2. Stage 3, foundations first: C-68 and C-70, then C-62, C-61, C-60, C-66, C-67; then FB-512+, FB-514, C-63; then FH-48, FH-49, FH-50, FH-52 (busy); BO-73, BO-74; ID-47 alongside, as it touches nothing else.
3. Stage 4: C-64, C-69, C-71, C-72, C-73, the sheet halves of FH-52 and BO-74.
4. With Productions' first release: C-75, FH-53. With Reports' first release: FH-54. With Availability's first release: ID-48.

## As built

C-68 (24 November 2026): the services are in `layers/core/server/programme/writes.ts` and exported
from `#modules/core`; core's own routes call the same functions underneath. Three points the table
in part 4 does not settle: `schedulePerformances` also refuses with `started` a draft whose start
has passed; a draft performance for a production made earlier in the same unit takes `made`, its
production's running time, and is refused `core.performance.not-placed` if neither production nor
space can take it; and `updateCredit` takes no visibility at all. Per-performance and line-up
credits, `collectionIds` and `shape` arrive with C-61, C-60 and C-62.

C-62 (24 November 2026): `core_performances.shape` (`timed` or `drop-in`, migration
`performance-shape`), set through `createPerformance` and the performance routes, changeable only
while a draft (`core.performance.shape-fixed`). A drop-in is stored with no doors and no intervals and
is refused `core.performance.drop-in-one-day` unless it opens and closes in one operating day. The
public production page reads "Open 10:00 to 17:00"; what's on already keeps a performance listed
until it ends (DI6). The console's performance window gains Timed or Drop-in, with "Open from" and
"Open until". Owed elsewhere then: booking emails' wording (Box office, DI4, since built), the
calendar feed (C-70, DI5) and runs of drop-ins.

DI4 in booking messages (30 November 2026): every Box office message that names a performance
(confirmation, reservation, release, cancellation, exchange) says a drop-in's time as "Saturday 14
March 2027, come any time between 10:00 and 17:00" in place of its start, and a confirmation's doors
line reads its opening time. Tested in `layers/box-office/tests/integration/checkout.test.ts`.


C-61 (24 November 2026): `core_performance_line_ups` (migration `performance-line-ups`) holds each
performance's acts in order, and `core_production_credits` gains `performance_id` and `line_up_id`.
The services are `lineUpsFor`, `addLineUpItem`, `updateLineUpItem`, `moveLineUpItem` and
`removeLineUpItem` in `layers/core/server/programme/line-ups.ts`, exported from `#modules/core`, with
routes under `/api/core/performances/:id/line-up` (ability `core.performance.schedule`); each write
announces `core.line-up.changed`. LU1, LU2 and LU4 are predicates on the statements
(`core.line-up.time-outside`, `core.line-up.already-in`, `core.credit.not-this-production`), and
updating a performance shifts its acts' set times in the same unit. `addCredit` takes `performanceId`
or `lineUpId`; `listCredits(productionId)` and the public production-wide credits now leave out
per-performance credits, which `listCredits(productionId, { performanceId })` and each public date's
`credits` carry. The console reaches a date's line-up and credits from "Line-up and credits" in its
menu on the production's Dates tab, and from the performance's own record page (30 November 2026). The public page lists
announced acts under each date, that date's credits, and "Also appearing in" on an act's own page.
Removing an act removes its credits; LU5 and LU6 needed no new code (the foreign keys cascade from a
deleted draft, and `core.production-team` reads every credit).

C-60 (24 November 2026): `core_collections`, `core_collection_productions` and
`core_collection_slugs` (migration `collections`; old addresses of a collection that has been public
redirect, as productions' do). Services in `layers/core/server/programme/collections.ts`:
`listCollections`, `getCollection`, `collectionsFor` (one bound parameter whatever the number of
ids), `publicCollection`, and the writes behind `/api/core/collections` (ability
`core.collection.manage`, on `core.collection`). CL1 is a predicate on every insert, including
`createProduction`'s `collectionIds`, and on a production's season change
(`core.production.in-season-collection`, remedy "Remove it from StageFest first"). CL4 copies
standing collections when a production is duplicated. Events `core.collection.published` and
`core.collection.changed` (payload `addedIds`, `removedIds`, as the kit names lists of ids).
Screens: Programme > Collections (list and record page with members dragged into order), a
picker on a production's Details tab, chips on the public production page, and
`/collections/<slug>`. `/collections`, `/seasons` and `/venues` are now reserved prefixes.
Differences from the spec: the colour check is that white or near-black text reads on it at 4.5:1
(chips and timetable blocks carry text), not a check against the brand's surfaces; the ability is
in the Producer role template, as there is no communications-officer template. The collection's image
is uploaded on its record page's Details tab (30 November 2026): chosen, described, checked, then put
to use with `POST /api/core/collections/<id>/image` (a new one sets the old aside, restorable while
core keeps it) and taken off with `DELETE`; the record's GET answers `image`. The upload helper
`useDescribedUpload` moved from Festival into the kit for it.

BO-74, the first half (29 November 2026): Box office contributes `festival.headcount` (box-office.door,
wrapping `headcountFor`), `festival.told-elsewhere` (box-office.ticket-holders: of the planners asked,
those whose account, or an account merged with it, holds a live ticket on a reserved or confirmed
booking for the performance), the measures `box-office.headcount-in` (people counted in, less presses
undone) and `box-office.walk-ups` (the same at timed performances only), and the Tonight hub figure
`box-office.inside` for drop-in performances, in attention from `box-office.door.full-warning`. A
`core.tonight-figure` read may now answer null, which leaves the figure off that performance. The
measures break down by performance, production, season, collection, venue, space, day and month. Out is now offered
on every drop-in performance (HC3), not only once `box-office.door.count-out` is on. The door's
`festival.sheet-section` comes with Festival's sheets.

FH-52 and BO-74, the sheet halves (29 November 2026): Front of house's "Crew on shift" and Box office's
"Door" sections on Festival's venue-day sheets, as tables; see Festival's build notes, "Venue-day
sheets and notes".
