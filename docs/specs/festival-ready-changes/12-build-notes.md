# Build notes

What the build settled that the parts above leave open, and where it differs from them. Each entry names its story.

## C-70: the calendar feed

- **Where it lives.** `layers/calendar-feed`, a support module (`support: true`) that Front of house requires, so it is on while Front of house is. Its table is `calendar_feed_tokens`; the feed is `server/routes/calendar/[file].get.ts`, served at `/calendar/<token>.ics` through `defineRoute` with the new `module` option. The address is made and reset by `POST /api/calendar-feed/me` and `/api/calendar-feed/me/reset`, shown on My account > Your calendar (`/account/calendar`) and on Front of house's My shifts, both through `CalendarFeedPanel`.
- **Coming on.** A contributor lists `calendar-feed` in `requires`, which is what brings the module on; contributing alone does not, since core owns the point.
- **CF3.** The marker is the core setting `core.calendar.site-marker` (managed, on the Advanced page's calendar group), set to the site's host in the same unit as the first address is made, or on the first serve if a carried-over address comes first. `siteMarker()` is in `#modules/core` for Availability's I4.
- **CF4 as a kit check.** `core.calendar-feed` is declared `publicSafe: true`. Each contribution lists in `from` the `<table>.<column>` its titles and locations come from, and `buildRegistry` refuses one naming a personal, free-text, special or per-row column, or one naming no columns. It checks the declaration, not the code, so a reviewer still checks the query matches it.
- **CF5.** The migration copies Front of house's rows across with their hash and generation and drops the old table. The token seed stays `front-of-house.feed`, so a carried-over address and a new one are worked out the same way, and `/api/front-of-house/calendar/<token>` still answers, now with the whole feed.
- **CF6.** Each contributor is asked in turn; one that throws is logged (`calendar-feed.contributor-failed`) and the rest are served. Erasure deletes the row through the plan (`onErasure: 'delete-row'`).
- **Front of house's events.** Places on published, completed or cancelled shifts in the window: requested is tentative; a cancelled shift or a place declined, withdrawn, released or removed is cancelled. Titles are the duty with the show or occasion; the briefing and the curtain time stay out of the feed and stay in the single-shift "Add to calendar" file, which now uses the feed's UID so adding both gives one event.
- **Window.** 30 days back to a year ahead; the contract leaves cancelled events to each contributor within that window.

## FH-49: crew calls and sign-up questions

- **Where it lives.** `layers/front-of-house/server/crew-calls.ts`; the console list is `/console/front-of-house/crew-calls` and each call's page has Details, Questions, Crew and Shifts tabs. A volunteer's page for a call is `/members/front-of-house/crew-calls/<id>`.
- **No `form_id` column.** The form is whichever one is attached to the call in forms' slot `front-of-house.crew-call` (limit one), so forms keeps the only record of which form it is. The Questions tab is forms' own `FormsSlotForms`; volunteers answer on forms' page through `FormsSlotOpen`.
- **Forms reads.** Two reads were added to `#modules/forms`: `slotAsks(slot, subject)` (a published form is attached) and `slotRespondents(slot, subject)` (each person's latest sent response, leaving out withdrawn, declined and test responses). Front of house now lists forms in `requires`; forms is always on.
- **CC1.** While a call is draft or open and has a published form, `signUp` and taking cover refuse `front-of-house.crew-call.questions-first` with the remedy "Answer the crew questions first, then sign up." A manager's assignment goes ahead and answers `crewQuestions: { crewCallId, name }`, which the rota shows as a warning. Once the call is closed, its shifts follow their own sign-up rules. The member's shift page swaps Sign up for "Answer the crew questions" while they owe answers, and My account's Upcoming lists the call for anyone on its shifts without answers.
- **CC2.** One response each and changing answers come from the placement's own terms (one per person, edits after sending), set when the form is attached. Closing the call does not yet shut the form; the placement's closing date does.
- **Joining shifts.** A shift made for a performance (one at a time, or from a rota template) joins the newest draft or open call for its production's season, in the same unit. Making a call, or giving it a season, brings that season's shifts that no call holds. An occasion shift names its call (`crewCallId`). Shifts now also carry `space_id`, copied from the performance.
- **Lifecycle.** Draft to open, open to closed, closed to open again, and closed to archived once `ends_on` has passed (`front-of-house.crew-call.not-ended` before then). Names are unique among calls that are not archived.
- **Ability.** `front-of-house.crew-call.manage` is in the Front of house manager preset for new installs; a theatre already running grants it to its role by hand. `crew-call.view-needs`, the question roles and the perks counts come with FH-50; the T-shirt and meal rules are already edited on Details.

## FH-50: T-shirts, meals and handouts

- **Where it lives.** `layers/front-of-house/server/perks.ts`. The Perks tab on a crew call shows the counts; the live handouts page is `/live/front-of-house/handouts/<call>` (and `/live/front-of-house/handouts`, which opens the only running call straight away).
- **Earned (CC3, CC4).** Worked out on every read from assignments that are confirmed, asking for cover, checked in or worked on the call's shifts that are not cancelled. A meal's minutes are the shifts' scheduled length, or the minutes recorded once worked, summed per local day. "Asked for that day" matches the meal-days answer by weekday name (the template's options) or by the date itself.
- **Which question is which.** `question_roles` holds question keys; left empty, the crew template's keys (`t_shirt`, `meal_days`, `dietary`) are used where the form has them. The Questions tab sets them from the attached form's questions. Forms gains `slotQuestions` and `slotAnswers` (each respondent's latest answers by key; special-category answers opened only when the host asks).
- **Needs.** Counted for `crew-call.manage` with any need shared by fewer than three people shown as "fewer than 3"; named only in "Show list" for holders of `crew-call.view-needs`. Every "Show list" read is audited.
- **HO1.** The insert carries its own guard, so two at once give one row; the loser is refused `front-of-house.handout.already` ("Someone has just handed this out."). A handout already standing is refused naming who and when ("Already handed out by Sam at 14:02.") before the insert is tried. Undo writes a reversing row; a unique index on `reverses_id` stops a second undo. A meal must be on one of the call's days.
- **HO2.** A handout not yet earned goes ahead and answers `earned: false`; the toast says so and the counts show such handouts separately.
- **Own record.** Handing yourself a perk is refused `core.access.own-record` in the service; the Owner stands above it, as everywhere. `handout.record` sits on the crew call rather than on the person, so the kit's owner rule could not do it.
- **Retention.** Handouts are append-only. The daily sweep clears the size once the call's last day is older than `front-of-house.retention.assignments`; the rows stay.
- **Not done.** The `leading-shift` fact does not bring `handout.record`, because the fact sits on a performance and the ability on a crew call; the Front of house manager preset has it. There is no `welfare-lead` preset yet to give `view-needs` to.

## FH-48: the rota grid and batches

- **Where it lives.** `layers/front-of-house/server/grid.ts`; the screen is `/console/front-of-house/grid` (Rota grid, under Front of house, for `shift.view`; changes need `shift.manage`).
- **Show nights.** The grid's days are show nights (0014): a shift called at 01:00 sits in the night before. A night's performance shifts are only counted on the venue's own line, linking to the rota, since they are planned there.
- **Picking cells.** Each venue has its own line, so a venue with no shifts yet can still be picked. "Apply a template" makes one batch for each venue picked, on the nights picked in it; "Add shifts" makes one shift in each picked duty cell. The spec's "Add a shift here" on an empty cell is this with one cell picked.
- **Batches.** `front_of_house_shift_batches` keeps the template, venue, space, title, nights and the local call and end times. Times are wall-clock times in the theatre's zone, so a batch across the clock change keeps 18:00 on both sides; an end at or before the call is the next morning. Every shift in a batch is a draft carrying `batch_id`; a template line whose duty is archived is skipped.
- **Removing a batch.** One statement cancels the batch's shifts with no places taken, judged on the row, so a sign-up racing the removal keeps its shift. Shifts with people on them stay and are listed back for a manager to deal with one by one. A removed batch leaves the Batches list.
- **Copy to other days.** A shift not tied to a performance copies to other nights at the same local times, as drafts outside any batch. A performance's shift refuses `front-of-house.copy.performance`.
- **Not done.** The Availability soft use (maybe, busy, unknown in the grid and the assign dialog) waits for Availability's first release: no `availability.levels` exists yet.

## C-69, C-71 to C-73, C-75: what other modules add to the public site

- **Where it lives.** Contracts in `layers/public-site/server/points/` and `layers/core/server/points/public-lines.ts`; reading them in `layers/public-site/server/shape.ts` and `layers/core/server/programme/public-lines.ts`. `docs/kit/interface.md` ("What other modules add to the public site") is the guide for a contributor.
- **Name.** The spec's `core.production.public-lines` became `core.public-lines`, because a point is `<module>.<noun>`.
- **Failing contributors.** A contributor that throws counts as not applying (and a menu that throws adds nothing), so the theatre's own site always shows.
- **Shape.** `/api/public-site/shape` answers `{ frontPage, menu, footer, productionBase }`. The public-site plugin reads it once, before the first page with the default layout, into core's `usePublicShape()`; the layout puts the menu and footer entries before the theatre's own, and the catch-all page draws the front page's component at `/`.
- **Address (C-73).** While a contributor applies, the show page answers `base`; `PublicSiteProduction` redirects `/whats-on` and `/shows` there (302), and the canonical link, event data and the sitemap use it. The contributor owns the page at its base. Emails and in-app links still name `/whats-on` and `/shows` and rely on the redirect, since core cannot read a public-site point.
- **Health.** More than one applying contributor for the front page or the address gives a warning on the health page; the first in manifest order is used.
- **Lines (C-75).** Trimmed, cut to 200 characters, empty ones dropped, ordered; drawn as plain text under the title, at the end of the credits (which then shows even with no credits) or at the foot of the page.
- **Not done.** Dropping a menu entry that points at a switched-off module's page is left to the contributor, which only applies while its own module is on.
- **Tests.** `layers/public-site/tests/integration/site-shape.test.ts`, through the `festive` fixture module.

## FB-514: moves the system makes

- **Where it lives.** `systemMove` in `layers/forms/shared/engine/evaluate.ts`; `followSystemMoves` and `arrive` in `layers/forms/server/stages.ts`, called after a submission (the public route and `addResponse`), a staff move and a resubmission. Checks in `shared/engine/checks.ts`. `docs/specs/form-builder/14-changes-2026-11-24.md` rows 12 to 17 record what was built.
- **Unit size.** A chain of five fits the unit's fifty statements with room to spare only because the person is told once, at the end of the chain. A form whose system moves open review rounds or queue several actions at each step may come close; if one is ever refused as too large, the remedy is a shorter chain.
- **The loop warning** is an audit entry (`detail.loop`) on the response; the health check joins it to the form's live version, so publishing a fixed version clears it.
- **Not done.** Records' own fields (FB-508) never take system moves, since they have no stages.

## C-67: a season's own public words

- **Where it lives.** The contract in `layers/core/server/points/public-wording.ts`; `publicWordingFor` and the clash check in `layers/core/server/programme/wording.ts`; the health check `core.public-wording`. On the public site, `usePublicWords` and the `public-site.words.*` defaults. `docs/kit/interface.md` ("A season's own public words") is the guide.
- **What changes.** The production page (the about heading, the access and effects lines of a date, the "has no warnings" sentences) and the season page's empty state take the words. The public production and season answers carry `wording`.
- **Emails and the feed.** No booking email names any of the eight words today (they say the show's title and date), so none changes. The calendar feed (C-70, lane A) should call `publicWordingFor` when it lands.
- **Failing contributors** count as not applying.
- **A season's own words.** Added with Festival's first slice: `terms` may be a function of the season, and a term may be the word itself rather than a key, since a festival's words are free text on its row. `usePublicWords` shows a term as written when no catalogue has it as a key.
- **Tests.** `layers/public-site/tests/integration/public-wording.test.ts`, through the `worded` fixture module.

## BO-73: door headcount

- **Where it lives.** The counter is `/live/door/<performance>/count`, reached by the Scan and Count tabs at the top of the live door. A performance never put on sale and with no bookings opens on Count (HC1). The server is `layers/box-office/server/headcount.ts`; the arithmetic, shared with the device, is `layers/box-office/shared/headcount.ts`.
- **Presses.** `POST /api/box-office/performances/<id>/headcount/taps` takes one press or an offline batch, oldest first, each with an id made on the device (`hct_`, as the kit makes ids). A stored id answers `sent` and changes nothing (HC2). Each answer says `counted`, `sent`, `out-not-offered`, `not-found`, `not-undoable`, `already-undone` or `too-late`, with the figures after.
- **Undo (HC5).** An undo is a row of kind `undo` naming the press it reverses; a unique index keeps a press from being undone twice. The device undoes its own newest press while `box-office.door.undo-within` lasts, measured by the device's clocks, so an undo made offline is judged when it was pressed. After the window, `POST .../headcount/correct` takes a reason from the new vocabulary `box-office.headcount-correction` and needs `box-office.headcount.correct` (which implies `ticket.admit`; added to the Front of house manager role template). The reason is kept on the row as `reason_term_id`, a column the data model above does not list, and the correction is audited with the reason's slug and no free text.
- **Figures.** `headcountFor(performanceIds)` answers as a set: `{ admitted, walkUps, in, out, inside, peak, capacity }`. `admitted` is tickets scanned and is never added to the counter's figures. `walkUps` is everyone counted in. `peak` is the most inside at once by the devices' clocks. `inside` never goes below nought.
- **Full.** The counter warns from `box-office.door.full-warning` per cent of capacity and reads "Full: n of capacity" at capacity, never refusing (HC4). `box-office.headcount.full` is announced once, the first time inside reaches capacity.
- **Out (HC3).** Out is offered while `box-office.door.count-out` is on. Drop-in performances (C-62) are not on `next` yet; when they land, `countsOut` in `headcount.ts` also answers true for them, and the counter's heading reads Inside for them.
- **Night report.** Box office's attendance section adds "Walk-ups counted in", "Counted out" (when any) and "Most inside at once" when the counter was used.
- **Left for BO-74.** The `festival.*` contributions wait for Festival's points, and `core.measure` for Reports'; the Tonight hub's "Inside now" figure waits for drop-in performances.

## FH-51: shadowed shifts for Training

- Sign-up (SH1): someone who does not meet the duty's requirements takes a shadow place instead of
  being refused, while `front-of-house.shifts.shadow-places` (default 1) has one free. A shadow is
  extra to the shift's places: `places_taken` never counts it, releasing it frees none and needs no
  cover, and the privacy recount leaves shadows out. With no shadow place free, or the setting at 0,
  the sign-up is refused as before. A manager's assignment is unchanged (it still overrides).
- The lead's tick (SH2): `POST /api/front-of-house/assignments/<id>/shadow { confirmed }` needs
  `front-of-house.shadow.confirm` on the performance (a default of the `leading-shift` fact, and
  implied by `shift.manage`), the person checked in, and the night report not yet signed off. Nobody
  ticks their own row, Owners included, because Training never counts a self-confirmation (H3).
  Clearing the tick sets both columns back to null in one statement.
- `front-of-house.shadow.confirmed` (SH3) carries `{ assignmentId, accountId }`. It is declared
  internal, as every Front of house event about a person is, though the spec's table says false.
- `front-of-house.shadowed-shift` on `training.step-source`: params `{ dutyId }`, picked in the
  course editor with `FrontOfHouseShadowDutyPicker`; occurrences are confirmed shadowing on that
  duty's shifts on or after the day asked, on the performance's operating day. Training now lists the
  event under `events.listens`, naming its `step-source-confirmed` listener.

## FH-52 (busy half): who is on shift

- Front of house contributes `core.person-busy`: each asked person's live places on draft or
  published shifts, call to end, kind `shift`, firm once confirmed (a request is not), with the shift
  as the record. Shadows count, since they are there all the same. Merged accounts are read through
  the account scope. The `festival.sheet-section` half waits for Festival.

## FH-53 (with Productions' show reports)

- `front-of-house.timing.recorded` { performanceId, timingId, kind, at } is announced on each record and
  correction of a timing; the id is the stored row's, so a correction carries the same one. Clearing a
  timing announces nothing.

## C-63: programme import

- **Sources.** A spreadsheet is a CSV (comma or tab) or an XLSX, read on the server without a library: the zip's central directory, `DecompressionStream('deflate-raw')`, shared strings and the workbook's first sheet, with 20 MB unpacked at most. The first row names the columns from a fixed list of headings (`COLUMNS` in `import/sources.ts`: Title, Date, Start, End, Room, and optionally Reference, Category, Track, Summary, Description, People), in place of a column-mapping step. Dates read as `2027-03-14`, `14/03/2027` or a spreadsheet's day count; times as `19:30`, `7.30pm` or a fraction of a day. An end earlier in the day than the start is after midnight.
- **References.** Rows with the same Reference are one production (`sheet:<reference>`); with no Reference, rows with the same title in the same import are (`import:<id>:<title>`), so only a sheet with a Reference column, or a pretalx event (`pretalx:<event>:<code>`), updates on a second import (IM2). Each date's `external_ref` adds its local start.
- **pretalx (IM5).** The address given becomes `.../schedule/export/schedule.json`, fetched by `fetchSchedule` with no credentials: the address and every redirect (three at most) go through webhooks' `refusedAddress`, the response is cut off at 2 MB, and `core.external.timeout` bounds it. Each session is one production of kind `event` with one date; speakers' public names become credits (role Speaker, the Cast section) and nothing else in the export is read. A start with no offset is refused, since it could mean any zone. A spreadsheet's productions are kind `own`, their people credited as Performer.
- **Times (IM4).** `placeLocal` places a local date and time in `core.locale.time-zone` and refuses the row as `no-such-time` when it reads back differently (the spring gap).
- **Preview.** `createImport` reads the source, keeps it as a private file in the slot `core.programme-import` (expiring after `core.import.keep-files`, 30 days by default, so the file sweep replaces a prune task), guesses the mapping where exactly one space, category or collection has the name, and stores the summary. Applying, mapping again and each chunk read the kept file again, so what is applied is what was previewed; an import whose file has gone can only be started again. Clashes (IM3) are warned in exclusive spaces against scheduled dates and the file's own.
- **Apply.** `applyImport` previews again and refuses refused rows or counts that differ from what the person confirmed, then queues `core.apply-import` on the bulk lane. Each chunk is its own unit holding as many items as fit `core.units.statement-limit` (an item costs 12 statements and 3 for each credit, ten credits at most), 50 at most; `core_imports.done` moves on in the same unit with the statement predicate `done = from`, so a chunk delivered twice does nothing. A refused chunk marks the import `failed` with the reason in `core_imports.failure`; the chunks before it stay. Two columns the data model did not list, `done` and `failure`, carry this.
- **Updates (IM2).** An existing production takes the source's title and, where the source has one, description; an existing date its times and space while it is a draft or scheduled. Nothing else changes, and a cancelled production is left alone.
- **Undo.** Stricter than the specification's guard: undo is refused while anything the import made is no longer a draft (a production published or past draft, or a date scheduled), naming up to ten, since tickets, shifts and scans only exist on scheduled dates. Otherwise `core.undo-import` deletes what it made, ten productions a unit, then any dates it added to productions it did not make. What it updated keeps the changes.
- **Ability.** `core.programme.import` implies `core.production.view`; no preset holds it, so the Owner grants it.
- **Screens.** `/console/programme/import` lists imports, and New import opens a dialog for the file or address, the season and the collection. The import's own page is a record page rather than the steps the screens part draws: the mapping, the preview, the rows refused and the clashes are on one page, Apply and Undo are its primary action with the counts confirmed, and the progress is read again every three seconds while a job works.

## ID-48: calendar consent

- **Where it lives.** `layers/core/server/identity/calendar-consent.ts`. A module declares a contribution to the identity point `core.calendar-consent` (contract in `server/points/calendar-consent.ts`): `offers(provider)`, checked before the redirect and again in the callback, so the module's own switch (`availability.import.google`) holds at the write path; and `received(unit, consent)`, which keeps the consent in the callback's unit and names the page to go to. It must refuse before its first write: a refusal sends the browser back with its code and the unit still commits.
- **Flow.** `GET /api/core/calendar-consent/<google|microsoft>?for=<contribution id>&back=<path>`, signed in only, redirects to the provider with PKCE, state and a nonce in a sealed cookie (`__Host-proscenium-consent`) that also holds the account. The provider returns to `/api/core/calendar-consent/<provider>/callback`, which swaps the code with the sign-in client, checks the ID token's issuer, audience, expiry and nonce, and hands the module `{ accountId, provider, subject, token }`. The subject is Google's `sub` or Microsoft's `<tid>:<oid>`, the same keys sign-in uses, so reconnecting the same account can replace the old connection. The token is the refresh token sealed with `sealSpecial`, never shown. Every refusal returns to `back` with `?consent=core.calendar-consent.<failed|not-granted|cancelled>` (or the module's own refusal code).
- **Never a sign-in (0008).** Nothing in the flow reads or writes `core_federated_identities` or a session, and the person must already be signed in as the account that started it. Google's organisation check and `hd` hint do not apply, so a personal Google calendar can be connected while Google sign-in stays Workspace-only. Microsoft uses the sign-in authority (one tenant, any organisation, or `common` when personal accounts are allowed).
- **Scopes (Availability I2).** Google `openid` and `calendar.freebusy`, with `access_type=offline` and `prompt=consent` so a refresh token always comes back; a person who unticks the calendar on Google's page is refused as not granted. Microsoft `openid`, `offline_access` and Graph `Calendars.ReadBasic`. Sign-in's scopes are never widened. Proof P-AV-1, against real accounts, still confirms these before AV-31 ships, including whether Google needs app verification for accounts outside the site's Workspace.
- **Ready.** `calendarConsentReady(provider)` is true once the provider card's client id and secret are saved; the sign-in switch does not matter, so a theatre can offer Microsoft calendars without Microsoft sign-in. The card's Manage slide-over shows a second redirect URI to register, `calendarCallbackUrl`, for Google and Microsoft.
- **Using it.** `calendarAccess(provider, token)` swaps the sealed refresh token for an access token and returns the replacement sealed when the provider rotates it (Microsoft does), for the module to store. `CalendarConsentLost` means the provider refused the refresh token (`invalid_grant`); any other failure is a plain error, counted like a failed read.
- **Revoking.** `revokeCalendarConsent(provider, token)` posts to Google's revoke endpoint and counts an already revoked token as done; any other answer throws, for the module's declared call to retry. Microsoft has no call to revoke one app's refresh token short of signing the person out everywhere, so it answers `forgotten` and deleting the token is the revoke; the person can remove the app at their Microsoft account's app permissions.
- **Audit.** The callback records `create` on the account with the provider and the contribution; the module audits its own row.

## C-64: a performance's video

- **Where it lives.** The parser and the player and watch addresses are `layers/core/shared/video.ts`; the write and VL2 are `layers/core/server/programme/performance-video.ts`; the player is the kit component `VideoPlayer`. Migration `performance-video` adds `video_url` and `video_kind` to `core_performances`, both nullable, with no CHECK, so nothing is rebuilt.
- **Setting.** `core.video.player-hosts` (a list of YouTube, Vimeo and Cloudflare Stream; YouTube and Vimeo by default) sits on Core's Programme settings under "Video".
- **Writing (VL1).** `PUT /api/core/performances/<id>/video` (`core.performance.schedule`) takes `{ videoUrl, videoKind }` or two nulls to clear. It works on a draft, scheduled or completed performance, so a recording can be added after the show; a cancelled one refuses. An address that does not parse to a switched-on host refuses `core.performance.video-host`; a missing kind, `core.performance.video-kind`. The console's performance menu gains Video, a small dialog with the address and Livestream or Recording.
- **Addresses.** YouTube (`watch?v=`, `youtu.be`, `/live/`, `/embed/`, `/shorts/` on youtube.com, www and m only), Vimeo (`vimeo.com/<id>` with an optional unlisted hash, `player.vimeo.com/video/<id>?h=`) and Stream (`iframe.videodelivery.net`, `watch.cloudflarestream.com` and `customer-<code>.cloudflarestream.com`, with a 32-character id). The player plays from `youtube-nocookie.com`, `player.vimeo.com` with `dnt=1`, or `iframe.videodelivery.net`; a signed Stream token plays from the last.
- **Showing (VL2 to VL4).** The public answer gives each performance `video` only while it shows (a livestream from doors, or the start for a drop-in, until the end; a recording from the end), parsed again from what was stored, with `playable` false when its host has since been switched off: then only the "Watch on" link shows. The player draws a notice naming the host with Play and "Remember for <host> in this browser" (kept in that browser's storage, never by the theatre); nothing is fetched from the host until Play, or on a later visit once remembered. The frame is sandboxed (scripts, same origin, presentation, pop-ups), `strict-origin` referrer, titled "Video: <production>, <date>", and never autoplays.
- **Frame list (VL5).** The site sends no content-security policy of its own, so a production page with a playable video sends `frame-src 'self'` and those players' origins, and other pages send none.
- **Not done.** No module mints signed Stream tokens yet, and no Stream account is configured anywhere, so Stream counts as switched on only through the setting. Training's lesson sections still link out to their video rather than using `VideoPlayer`. The end-to-end cases (no request before Play, keyboard) are for the browser tier.
- **Tests.** `layers/core/tests/unit/video.test.ts` (VL1 parsing), `layers/core/tests/integration/performance-video.test.ts` (VL1 refusals, VL2 for both kinds, a switched-off host).
