# 4. Interface to other modules

Festival requires only core. Everything it takes from another module comes through a point that module contributes to, or an event it hears; everything it gives goes the same way. Names follow Foundations' naming rules. Names agreed with other third-round threads on 23 November 2026 are marked *agreed*.

## Manifest outline

```ts
defineModule({
  id: 'festival', manifest: 1, since: '<release>', stability: 'experimental',
  requires: ['core'],
  uses: ['box-office', 'front-of-house', 'companies', 'programme-planning', 'reports', 'public-site'],
  // settings, abilities, records, tables, events, jobs, tasks, points, contributes: below
})
```

## Record types

| Record | Table | Parent | Used for |
| --- | --- | --- | --- |
| `festival.festival` | `festival_festivals` | `core.season` | Grants on one festival, the map file slot, audit |
| `festival.exhibition` | `festival_exhibitions` | `core.production` | Audit |
| `festival.work` | `festival_works` | `festival.exhibition` | The image file slot, the artist's owner grant, audit |

## Services

Exported from `layers/festival/server/services.ts` for any module that lists `festival` in `requires`. None does today; they exist for a theatre's own module.

| Service | Answers |
| --- | --- |
| `festivalOf(seasonId)` | The festival for a season, or null |
| `festivalDays(festivalId)` | Its days with labels and grid bounds |
| `isOnTimetable(performanceId)` | Whether the performance is on an announced festival's timetable |

## Points Festival declares

| Point | Kind | Contract | Contributors |
| --- | --- | --- | --- |
| `festival.sheet-section` | code | `{ id, label, order, ability, component, rows(spaceId, operatingDay) }`. Rows are read on the server as the viewer, in one bounded statement, within two seconds (VD-3) | *agreed:* Front of house, crew on shift there (FH-52); Box office, door counts (BO-74); Companies, `companies.calls` (get-ins, get-outs, calls, day-of contact). Open to Productions (tech notes) |
| `festival.told-elsewhere` | code | `accountsAlreadyTold(performanceId, accountIds) → accountIds` | *agreed:* Box office, its ticket holders (BO-74) |
| `festival.headcount` | code | `counts(performanceIds) → { [id]: { admitted, walkUps, in, out, inside, capacity } }`, ids chunked at 90 | *agreed:* Box office, wrapping `headcountFor` (BO-73, BO-74) |

## What Festival contributes

| Point | Owner | Contribution |
| --- | --- | --- |
| `core.public-wording` | core (C-67, *agreed*) | `festival.wording`: applies to a season with an announced or archived festival; terms from the row or the settings |
| `core.navigation` | core | Console, Programme group: "Festivals" (`/console/festival`). Live: "Festival control" (`/live/festival`). Account: "My plan" while any festival is announced or running |
| `core.record-tab` | core | "Festival" on `core.season`; "Works" on `core.production` |
| `core.account-section` | core | "My plan" (audience side); "My works" (members side, shown only with a linked work) |
| `core.upcoming` | core | Starred events still to come, labelled "In your plan" |
| `core.home-card` | core | Console: "Festival today" while one is running, linking to control and the day's sheets |
| `core.public-component` | core | `::festival-timetable{festival=… day=…}` and `::now-and-next{festival=…}` for a theatre's own pages |
| `core.file-slot` | core | `festival.map` (owner `festival.festival`, one image, public) and `festival.work-image` (owner `festival.work`, one image, public, alt text required, cleaned of metadata) |
| `core.notification-type` | core | `festival.plan-changed` (audience, topic `festival.plan`, email and inbox); `festival.work-taken-down` (staff, holders of `festival.work.manage` on the production) |
| `core.notification-topic` | core | `festival.plan`, audience side, so a person can turn plan notices off |
| `core.browser-storage` | core | `festival.device-plan`, local storage, not essential |
| `core.privacy-record` | core | Plans ("to remind you what you chose and tell you of changes"; legitimate interests; kept for `festival.plan.keep-for`), works credited to you |
| `core.erasure-handler` | core | Delete plan entries; clear `artist_account_id`; anonymise `author_name` on notes |
| `core.record-resolver` | core | Names and links for `festival.festival` and `festival.work` |
| `core.health-check` | core | `festival.days-outside-season` (FS-6); `festival.no-columns` (an announced festival with no column shown) |
| `core.measure` | core (Reports' contract) | `festival.planners` (distinct people with a plan, by festival, collection or day); `festival.stars` (sum, by performance, production, season, collection, venue, space, day) |
| `reports.report` | Reports | `festival.attendance-return`: scope season, rows day by space, columns `box-office.headcount-in`, `box-office.walk-ups`, `festival.stars`; the figure a festival gives its funder |
| `companies.engagement-panel` | Companies (*agreed*) | `festival.information`: festival days, the act's slots on the timetable, map, visitor information; applies when the engagement's season is a festival |
| `programme-planning.board-days` | Programme planning (*agreed*) | Reader: season id to festival days and labels, or nothing |
| public-site.production-section | Public site (C-69, agreed) | festival.works: the works grid on an exhibition's production page (P6), after the credits; appliesTo is true only when the production has a shown work |
| core.calendar-feed | core (C-70, agreed) | festival.plan: events(accountId, from, to) returns the person's starred performances in announced festivals, each { key: the performance id, startsAt, endsAt, title: the production's public title, location: the space, status: cancelled when cancelled }. Drop-in performances are sent with transparent true so they never block a calendar. Titles are public-safe (PL-7) |

**For the festival site (option D, TT-10 to TT-13), asked of Festival-ready changes on 23 November 2026.** Festival needs three things from the public site that a module cannot do for itself. Agreed the same afternoon as C-71, C-72 and C-73, and C-69 for venues.

| Point or change | Owner | What Festival gives or needs |
| --- | --- | --- |
| `public-site.front-page` (C-71, *agreed*): `{ id, component, appliesWhen() }`, first applying contributor wins | Public site | Festival contributes the front page component, with `appliesWhen` true only while `festival.site.shape` is `festival` and a festival exists (TT-10) |
| `public-site.menu` (C-72, *agreed*): `{ id, order, entries(), footer(), appliesWhen() }`; the theatre's own items stay | Public site | Festival contributes Events and Venues first and the "Past festivals" footer list, under the same condition (TT-12) |
| Production address | Public site | A way for production pages to answer at `/events/<slug>` with `/shows/<slug>` redirecting, while the shape is `festival` (TT-11, TT-13) |

The production address is `public-site.production-address` (C-73, *agreed*): `{ id, base: '/events', appliesWhen() }`; `/shows/<slug>` and `/whats-on/<slug>` redirect temporarily while it applies, and Festival owns the redirects back from `/events` when it stops. Venues use `public-site.venue-section` (C-69, *agreed*, keyed by venue): the public site already serves `/venues` and `/venues/<slug>` (and `/shows`, `/seasons`, `/whats-on`), so Festival owns no venue route; it contributes a section listing the current festival's events at that venue, under the same condition. Of the new addresses only `/events` is Festival's own, served while the shape is `festival`; Integration has added it to Foundations' reserved prefixes beside `/festival` (23 November 2026).

**Practice scenarios.** Every `/live` page other than the live home needs a `core.practice-scenario`, and the build refuses one without (Matt's answer to Practice mode question 5, 24 November 2026). Festival ships two, each with its own sample set:

| Contribution | Page | Sample set |
| --- | --- | --- |
| `core.practice-scenario` `festival.control` | L1, `/live/festival` | A sample three-day festival with five columns, timed and drop-in performances, and door counts from a fake `festival.headcount` contributor that cross the amber and red thresholds |
| `core.practice-scenario` `festival.sheet` | L2, `/live/festival/<space>` | One sample space's day: a running order, a crew and a door-count section from fake contributors, a failing section showing "Not available just now", and two day notes |

Box office's door headcount is practised in Box office's own door-scan scenario.

## Events

**Announced**, ids only, version 1:

| Event | Payload | Why |
| --- | --- | --- |
| `festival.festival.announced` | `{ festivalId, seasonId }` | Communications or a webhook may tell the world the timetable is out |
| `festival.festival.archived` | `{ festivalId, seasonId }` |  |
| `festival.work.taken-down` | `{ workId, productionId }` | Reaches staff through the notification; announced for webhooks |

**Heard:**

| Event | Owner | Festival does |
| --- | --- | --- |
| `core.performance.rescheduled`, `core.performance.moved`, `core.performance.cancelled` | core | Queues `festival.tell-planners` (PL-5) |
| `core.season.archived` | core | Archives the season's festival (FS-4) |
| `programme-planning.plan.published` | Programme planning (*agreed*) | Announces the festival when `opens` is `with-plan` (FS-2) |

## Jobs and tasks

| Name | Kind | Lane or schedule | Does |
| --- | --- | --- | --- |
| `festival.tell-planners` | job | prompt | PL-5, one performance per job, accounts in chunks of 90 |
| `festival.open-timetables` | task | every 5 minutes | FS-2 for `at-time` festivals |
| `festival.prune-plans` | task | daily 04:20 | PL-8 |
| `festival.prune-notes` | task | daily 04:25 | Deletes day notes past `festival.sheet.notes-keep-for` |

## Routes

Every route names an ability or is public, and a rate-limit class (Foundations). The prefix /festival is on Foundations' reserved list (integration ruling, 23 November 2026). Under ruling R3-12 a person's starred events reach their calendar through core's single personal feed (core.calendar-feed, C-70), so Festival has no private feed route and no feed table.

| Route | Ability | Rate class |
| --- | --- | --- |
| `GET /api/festival/public/<slug>` (home, days, columns, filters) | public | default |
| `GET /api/festival/public/<slug>/day/<date>` | public | default |
| `GET /api/festival/public/<slug>/now` | public | default |
| `GET /festival/<slug>.ics` | public | default |
| `GET /api/festival/plan/<festival>`, `PUT` and `DELETE /api/festival/plan/<performance>` | signed-in | write (reads: default) |
| `POST /api/festival/plan/<festival>/keep-device` (idempotent) | signed-in | write |
| `/api/festival/festivals/...` (create, edit, days, columns, announce, archive) | `festival.festival.manage` | write |
| `/api/festival/works/...` | `festival.work.manage`, or the owner grant for an artist's takedown | write |
| `GET /api/festival/sheet/<festival>/<space>/<date>` | `festival.sheet.view` | default |
| `POST /api/festival/sheet/<festival>/<space>/<date>/notes` | `festival.sheet.note` | write |
| `GET /api/festival/control/<festival>` | `festival.control.view` | default |
| `GET /api/festival/attendance/<festival>` | `festival.attendance.view` | default; its download, export |

Festival site routes, answered only while `festival.site.shape` is `festival` (TT-11) and redirected otherwise (TT-13):

| Route | Ability | Rate class |
| --- | --- | --- |
| `GET /` (through `public-site.front-page`) | public | default |
| `GET /events`, `GET /events?day=<date>` | public | default |
| `GET /events/<slug>` (the production page, through the public site's production-address hook, which also redirects `/shows/<slug>`) | public | default |
| None for venues: `/venues` and `/venues/<slug>` are the public site's, with Festival's section contributed | public | default |
| `GET /api/festival/public/current` (which festival is current, TT-10) | public | default |
