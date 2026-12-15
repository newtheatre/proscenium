# 2. Data model

Festival owns seven tables, all prefixed `festival_`, in the Foundations layout (Data-class registry). Every table also has `created_at` and, unless append-only, `updated_at`; they are internal, kept on erasure, and left out of the lists. Ids are time-sorted. Nothing here holds money: a work's price is a displayed figure, never a sale.

## Id prefixes

| Prefix | Table | Holds |
| --- | --- | --- |
| `fvl` | `festival_festivals` | One festival season |
| none | `festival_days` | One festival day; keyed by festival and operating day |
| none | `festival_columns` | One space shown on the timetable; keyed by festival and space |
| none | `festival_plan_entries` | One starred performance; keyed by account and performance |
| `fft` | `festival_feed_tokens` | Withdrawn: the My plan feed is core's calendar feed (C-70) |
| `exh` | `festival_exhibitions` | The works list belonging to one drop-in production |
| `exw` | `festival_works` | One work in an exhibition |
| `fdn` | `festival_day_notes` | A note on a venue-day sheet |

## Festivals

**`festival_festivals`**: realm operational; subject none; no retention; not append-only.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `season_id` | ref `core_seasons` | not null, unique; on delete cascade | internal | keep | One festival per season at most |
| `state` | text | not null, `draft`, `announced`, `archived` | internal | keep | Part 3. Running and over are worked out from the days, never stored |
| `opens` | text | not null, `manual`, `with-plan`, `at-time`; default `with-plan` | internal | keep | How the public timetable opens |
| `opens_at` | timestamp | required when `opens` is `at-time` | internal | keep |  |
| `announced_at` | timestamp | nullable; set once | internal | keep | When the timetable became public |
| `word_event` | text | at most 30 | public | keep | Replaces "production" on public pages; null takes `festival.wording.event` |
| `word_events` | text | at most 30 | public | keep | The plural; null takes the setting |
| `word_festival` | text | at most 30 | public | keep | Replaces "season"; null takes `festival.wording.festival` |
| `info` | text | Markdown, at most 5,000 | public | keep | Visitor information shown on the festival home |
| `travel_minutes` | integer | 0 to 60, nullable | internal | keep | Time to move between two venues for My plan's clash check; null takes `festival.plan.travel-time` |
| `created_by` | account | role actor, on merge alias, nullable | personal | keep |  |
| `archived_at` | timestamp | nullable | internal | keep |  |

The festival map is a file in slot `festival.map` owned by `festival.festival` (part 4), so it needs no column.

**`festival_days`**: realm operational; subject none; key (`festival_id`, `operating_day`).

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `festival_id` | ref `festival_festivals` | not null; on delete cascade | internal | keep |  |
| `operating_day` | date | not null; inside the season's dates | public | keep | An operating day: 04:00 to 04:00 in the theatre's zone |
| `label` | text | at most 40 | public | keep | "Opening night". The day tab shows the weekday and date when null |
| `grid_from` | integer | 0 to 1,439 minutes after midnight | public | keep | Top of the grid; null fits the first performance |
| `grid_until` | integer | 1 to 1,680, greater than `grid_from` | public | keep | Foot of the grid; past 1,440 is after midnight, up to the 04:00 rollover |
| `note` | text | at most 200 | public | keep | One line under the day tab: "Free entry all day" |

**`festival_columns`**: realm operational; subject none; key (`festival_id`, `space_id`).

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `festival_id` | ref `festival_festivals` | not null; on delete cascade | internal | keep |  |
| `space_id` | ref `core_spaces` | not null; on delete cascade | internal | keep |  |
| `short_label` | text | at most 20 | public | keep | Grid header; null takes the space's name |
| `colour` | colour | contrast checked against the page background | public | keep | Column stripe and phone list marker |
| `sort` | integer | not null | internal | keep | Left to right on the grid |
| `shown` | boolean | not null, default true | internal | keep | A hidden column's performances go to the last column, "Other venues" |

A performance in a space with no column row is shown under "Other venues" too, so nothing published is ever missing from the timetable.

## My plan

**`festival_plan_entries`**: realm audience; subject `account_id`; retention `festival.plan.keep-for` after the festival's last day; not append-only; key (`account_id`, `performance_id`).

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `account_id` | account | role subject, on merge handler | personal | delete row | The merge handler moves rows to the surviving account and drops duplicates |
| `performance_id` | ref `core_performances` | not null; on delete cascade | internal | delete row |  |
| `festival_id` | ref `festival_festivals` | not null; on delete cascade | internal | delete row | Copied from the performance's season, for the retention scan and the per-festival read |
| `came_from` | text | not null, `star`, `device` | internal | delete row | `device` when merged from the browser at sign-in |

A person not signed in keeps the plan in the browser (`localStorage`, key `festival-plan-<festival id>`, a list of performance ids), declared to `core.browser-storage` as not essential. Nothing about it reaches the server until the person signs in and chooses to keep it.

**No feed table.** Starred events reach a person's calendar through core's single personal feed: Festival contributes them to `core.calendar-feed` (C-70, integration ruling R3-12), so it stores no feed token. The table `festival_feed_tokens` and its prefix `fft` are withdrawn.

## Exhibitions

**`festival_exhibitions`**: realm operational; subject none; not append-only.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `production_id` | ref `core_productions` | not null, unique; on delete cascade | internal | keep | Any production may have works; the screens offer it for one whose performances are drop-in |
| `works_from` | timestamp | nullable | internal | keep | Works stay off the public page until then (a reveal at the opening); null shows them once the production is published |
| `show_prices` | boolean | not null, default true | internal | keep |  |
| `enquiries` | text | not null, `none`, `email`; default `none` | internal | keep | How a visitor asks about buying |
| `enquiries_email` | email | required when `enquiries` is `email` | public | keep | An organisation address (a role mailbox), never a person's: the screen says so |
| `order_by` | text | not null, `manual`, `artist`, `title`; default `manual` | internal | keep |  |

**`festival_works`**: realm operational; subject `artist_account_id`, unlinked rows for staff (redact ability `festival.work.manage`); no retention; not append-only.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `exhibition_id` | ref `festival_exhibitions` | not null; on delete cascade | internal | keep |  |
| `title` | text | not null, 1 to 120 | public | keep |  |
| `artist_name` | text | not null, 1 to 120 | public | keep | The credited name, kept on erasure as core keeps a credit's printed name |
| `artist_account_id` | account | role subject, on merge alias, nullable | personal | clear | Links the work to the artist's account, for "My works" and their takedown |
| `medium` | text | at most 120 | public | keep | "Oil on canvas" |
| `dimensions` | text | at most 60 | public | keep | Free text, as galleries write it |
| `year` | integer | 1000 to 9999, nullable | public | keep |  |
| `description` | text | at most 1,000 | public | keep |  |
| `location` | text | at most 40 | public | keep | "Wall B, 3". On the label and the price list |
| `sale` | text | not null, `not-for-sale`, `for-sale`, `sold`; default `not-for-sale` | public | keep |  |
| `price` | integer | minor units, 0 or more, required when `sale` is `for-sale` | public | keep | In the theatre's currency. Shown, never charged |
| `image_shown` | boolean | not null, default false | internal | keep | The artist agreed to the image being shown online. False keeps the image off public pages; labels still print |
| `image_credit` | text | at most 120 | public | keep | Photographer of the image, when not the artist |
| `state` | text | not null, `draft`, `shown`, `withdrawn`; default `draft` | internal | keep | Part 3 |
| `sort` | integer | not null | internal | keep | For `order_by` manual |

The image is a file in slot `festival.work-image`, owned by `festival.work`, at most one per work, alt text required (part 4). It is a file of its own, never a gallery photo, because the image is the work and its rights stay with the artist (agreed with the gallery plan).

## Venue-day notes

**`festival_day_notes`**: realm operational; subject `author_id`; retention `festival.sheet.notes-keep-for` after the festival's last day; append-only (a correction is a later note).

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `festival_id` | ref `festival_festivals` | not null | internal | keep |  |
| `space_id` | ref `core_spaces` | not null | internal | keep |  |
| `operating_day` | date | not null | internal | keep |  |
| `body` | text | 1 to 2,000 | internal, free text | keep | Staff hand-over notes. The screen asks for no personal details; an incident goes to Front of house instead |
| `author_id` | account | role actor, on merge alias | personal | keep |  |
| `author_name` | text | not null | personal | anonymise | The name as it was; the one update the append-only trigger permits |

## What Festival does not store

- Attendance. Counts are Box office's taps (BO-73); Festival reads them through `festival.headcount` and `core.measure`, and keeps no copy.
- Anything about a performance. Times, spaces, shape, line-ups, collections and cancellation are core's, read live.
- Who is credited on an act, who the act's contact is, or the act's tech needs. Core and Companies own them.
