# 12. As built

Where the build departs from, or is narrower than, this specification and the second-round base it amends. The build is the reference from here on.

## Base (TR-01 to TR-08, TR-17 to TR-20), 24 November 2026

- **Tables.** All seventeen tables, with their checks and indexes, are in the first migration (`training-base`), so later slices add code, not schema. The places trigger that keeps `training_sessions.places_taken` is added by hand to that migration, as Bar's sale-line triggers are.
- **Step kinds.** The course editor's input takes session, practical, reading and certificate steps. Lesson, quiz, activity and declaration steps are accepted once the slices that sign them off are built; the table already allows all eight.
- **Superseding.** A new training record is written in three statements: every awarded record for the person and course is first marked superseded by itself, then the new row is inserted, then those rows are pointed at it. This keeps both the one-awarded index and the reference to the new row true at every statement.
- **What counts after an award.** A renewal or a retraining counts only sign-offs made after the training record it follows (or, after a revocation, after the revocation), so the sign-offs that earned a record never renew it.
- **Reading steps.** Opening the material is noted in the cache for a day, keyed by the sign-in session and the step; confirming without that note is refused `training.reading.not-opened`.
- **Guards and the Owner.** The own-sign-off and own-award guards apply to everyone, the Owner included: they are four-eyes rules, which Matt's ruling of 23 November 2026 on own records leaves in place. Revoking one's own record is not guarded, since it is never to one's benefit.
- **Abilities** are declared with the first route that needs them, as the conformance check requires. This slice declares `course.view`, `course.manage`, `sign-off.record`, `record.view`, `record.award`, `record.revoke` and `settings.manage`. The fact `training.competent` comes with competencies.
- **The point `training.step-source`** is declared in this slice, for Front of house's FH-51; its contract file came with shadowed shifts (below).
- **Notifications.** `training.record-awarded` (topic `training.records`, can be switched off) and `training.record-revoked`; the expiry, lapse and cut-short notices came later (below).
- **Settings.** The seventeen of the second round plus `evidence.chase-after` and the two quiz settings. The video settings and Stream credentials come with uploaded video. Training's settings are on its page under Admin > Modules, following the platform's convention, not at `/console/training/settings`.

## Competencies (TR-22, TR-23, TR-35 to TR-37, TR-50), 24 November 2026

- **Verdicts** (`layers/training/server/verdicts.ts`) follow R2 to R8: one query for the asked competencies' active route items, one for the training records of the asked accounts over the merged account scope, then one kit `requirements.check` for the recognised items of pairs no route made of courses alone already holds. Nothing is stored.
- **The requirement source** answers `training:<competency id>`. A retired or unknown competency answers `unavailable`, so the host's `whenUnavailable` decides, as for Training switched off. It has no `checkAbility`: a rota asks about anyone. A person not signed in is not met, with a reason asking them to sign in.
- **Recognised items and other sources' guards.** A recognised item is checked as the actor of the request, so a source with a `checkAbility` (Membership, Awards and access schemes have one; roles do not) answers not met for someone else unless the actor may ask it.
- **Saving routes** sends every route in order. A route sent with its id keeps it; one sent without an id is new; a route left out is retired and kept after the others, never deleted (R9). A route's items are replaced whole. Course items must name existing courses.
- **Holders before and after** are both in the answer to the save, not shown before it: the screen shows the count beside the routes, and the save's answer says what it became. Counting holders reads people with a current record for a course of the competency, so a person holding it only through a recognised item is not counted.
- **References** of recognised items must look like `<source>:<id>`; a `training:` or `fact:training.` reference is refused `training.route.self-reference` (R7), as the table's check also does.
- **The learner's page** (`GET /api/training/me/competencies/<slug>`) lists active routes with progress per item; each course item also carries its `slug` and, when not held, its next session open for sign-up (see M13 below).
- **The fact `training.competent`** is declared `pin: true` with no default abilities, as part 4 says. It is judged by the same verdict as the source, now.

## Sessions (TR-09 to TR-14), 24 November 2026

- **The last place** is one conditional insert: booked only while `places_taken < capacity` on the statement, so of two people pressing at once one gets the place and the other is refused `training.session.full` with the waiting list offered (P2). The places triggers keep `places_taken`, and the table's check backs them.
- **Promotion** reads the first people waiting, then promotes them in the same unit, each only if still waiting when the statement runs, and tells them (P3, P4). A place promoted from the waiting list keeps its `waiting_since`, which is how it may be cancelled up to the start.
- **Rooms.** Publishing, or moving a published session, asks core's `isSpaceFree` (leaving out Training's own contribution) and Training's own published sessions, and refuses `training.session.space-taken` (P10). The refusal does not yet name what holds the space. Training contributes published sessions to `core.space-busy` as `training-session`, labelled "Training session", never giving way; so Training now requires the support module `occupancy`, as Spaces does.
- **Trainers of a session** are those named on it, or else the course's trainers. They are told of changes and cancellation, and named when it is too late to cancel.
- **Attendance** is marked from the start until `training.sessions.mark-within` after the end, never on one's own place (`training.own-attendance`). Marking attended writes one sign-off per session step of the version the session is held under, and evaluates the award, per person in the same unit; marking absent voids those sign-offs. These are statements per person rather than one set-wise statement, since each person's award is evaluated on its own; a session's capacity bounds them.
- **Walk-ins** without an account are found or made through `findOrCreateAccount` with origin `staff`.
- **Reminders** are sent by the task `training.send-reminders` every 30 minutes, once per place through the notification's dedupe key rather than a marker column. The reminder can be switched off under the topic `training.sessions`; every other session notice cannot.
- **Not yet:** the overdue-attendance card for trainers (P8), telling a holder whether attending would renew (P6), and the screens. Deleting a space a session was ever held in is refused by core as `core.space.in-use` (1 December 2026), past sessions included, since `training_sessions.space_id` keeps its foreign key; the refusal does not yet name the sessions.
- **Abilities** added: `session.manage`, `session.run` (mapped by default to the course-trainer fact, beside `sign-off.record`), `place.book` and `place.manage`.

## Online lessons and quizzes (TR-39, TR-40, TR-42 to TR-45), 24 November 2026

- **Lesson sections** are saved on their own for a lesson step of the version in preparation (`PUT .../steps/<step>/sections`). Saving the course's steps keeps the sections of a step that stays a lesson. Starting a version copies every section, each carrying from the one it copies; ticking "changed" clears the carry (O5).
- **Reaching** is one row per person and section; reaching again inside the window changes nothing, and a reach from before the progress window or the last award is renewed. Progress on a section counts for the sections that carry from it. Reaching the last unreached section writes the `lesson` sign-off and evaluates the award in the same unit (O2). A practice section is reached the same way, by "I've tried it" (O3).
- **Video** in a section is an `https` address for now. The allowed hosts and uploaded video come with the video slice.
- **Quizzes.** A quiz step names a form attached to the course in the Forms slot `training.quiz`. Publishing the version pins each quiz step to its form's live version, and refuses `training.quiz.not-marked` unless that version has correct answers and a pass mark (Q1). For this, Forms gained one read in its services, `slotQuiz`.
- **Taking a quiz** sends the answers to Forms' `addResponse` with the pinned version in the same unit, inserts the attempt with the failed count as the statement's predicate (`training.quiz.limit`), and on a pass writes the `quiz` sign-off and evaluates the award (Q2, Q3). A refused attempt leaves no response in Forms.
- **What the person sees** is the score and pass or fail always, and which questions were right with their feedback as the step's `show_answers` allows. The correct answers themselves are not sent yet.
- **A passed quiz** is refused `training.quiz.passed` while it still counts towards completing the course; once a training record is awarded, taking it again counts towards renewal (A2).
- **Allowances** need `training.sign-off.record` at the course and are refused for oneself (`training.own-allowance`).
- **Sessions on a new version.** Publishing a version moves sessions not yet started onto it (V7).

## Shadowed shifts and step sources (TR-49), 24 November 2026

- **The contract** for `training.step-source` is `layers/training/server/points/step-source.ts`: part 5's table, with the picker as an optional component name and `since` a theatre-local day. A source's parameters are checked against its schema when the steps are saved, and a source that is not on is refused `training.step.source-unknown`. `GET /api/training/step-sources` lists the sources of modules switched on, for the course editor.
- **An activity step** takes `sourceId`, `sourceParams` and `timesRequired` (1 to 20). Starting a version copies the source and its parameters.
- **Reading a source** asks for the person's merged accounts at once, from the later of the start of the progress window and the day of their last award. An occurrence is skipped, never refused, when it is unconfirmed, confirmed by the person themself, outside that range, or already signed off for the course. Each new one writes an `activity` sign-off dated on its day, keeping the source, the occurrence and who confirmed it, and the award is evaluated once per course after them. The partial unique index settles two reads at once: the second insert does nothing.
- **Once per course.** An occurrence counts once towards a course, even when two of its steps read the same source; it counts again towards another course that reads it.
- **When Training reads** (H2): on `POST /api/training/courses/<id>/activity`, which the course page calls when the person opens it; from the listener `step-source-confirmed`, which reads the sources whose `event` is the one heard; and in the daily task `training.sweep-records` at 06:00, one unit per person and course, for everyone with a sign-off inside the progress window on a live course with an activity step.
- **Listening.** Training's `events.listens` cannot name an event no module announces yet, so the entry `'front-of-house.shadow.confirmed': 'step-source-confirmed'` is added in Front of house's FH-51 pull request. Each later source adds its own line naming the same listener.
- **Tests** use the fixture module `stint` in `tests/fixtures/modules`, whose source `stint.shift` keeps shifts in memory, so Training's tests do not need Front of house.

## Certificates and declarations (TR-21, TR-46 to TR-48, TR-52), 24 November 2026

- **Steps.** A certificate step takes its recognised qualifications (up to 20, each with issuers) and whether another may be named (default yes). A declaration step takes whether a file is required, optional or forbidden, and optionally a form attached in the Forms slot `training.declaration`, pinned to its live version on publishing like a quiz (V9; refused `training.declaration.form-unavailable` without one).
- **Files.** Training uploads evidence files through its own route (`POST .../steps/<step>/evidence-file`), under a new evidence id that the person then sends with the evidence; core checks the file in its job, and sending refuses a file still being checked. The slot `training.evidence-file` has `record` access, answered by Training's `core.file-access` contribution: the subject, or a holder of `training.evidence.verify` at the course, whose opening is audited as a read (E4). A step forbidding files refuses an upload and a reference (E2).
- **Who sends.** The person sends their own while `training.evidence.self-submit` is on; a holder of `training.evidence.verify` at the course may send for anyone. Only one piece of evidence per step waits at a time (`training.evidence.waiting`); withdrawing it allows another.
- **Seen only.** A certificate seen by a verifier (`POST .../evidence/seen`) is written verified at once with no file or reference, and signs off in the same unit. Only certificate steps take one.
- **Checking.** Verifying or approving writes the `evidence` sign-off, dated the day it was checked, and evaluates the award in the same unit (E1); evidence that expired while it waited is refused (E3). Rejecting needs a reason, which the person sees on their list (E6). Nobody decides their own (`training.own-evidence`), whatever their role.
- **Qualifications.** With a list on the step, a qualification must be chosen; one not on the list is refused unless the step allows another, and the queue marks it `notOnList` (E7).
- **Declarations** need a statement; the step's questions, if any, are sent to Forms' `addResponse` against the pinned version in the same unit (E5). A declaration's own end date, if given, brings the record forward as a certificate's does (E9).
- **The queue** (`GET /api/training/evidence`) lists waiting evidence oldest first on the courses where the person may verify, filterable by kind and course, and marks what has waited past `training.evidence.chase-after` as overdue (E8). The console home card is "Training's home cards" below; the weekly digest is TR-26, later.
- **Notifications.** `training.evidence-submitted` goes to the holders of `training.evidence.verify` at the course (optional, topic `training.records`); `training.evidence-decided` tells the person the outcome and cannot be switched off.
- **Erasure and the download.** See "Evidence files and the person's data (TR-15)" below. The retention sweep deletes them too (Retention, below).

## Expiry warnings, lapses and cut short (L3, V6), 24 November 2026

- **The daily task** `training.sweep-records` (06:00) now also warns each holder once when `training.records.warn-before` remains (`training.record.expiring`, notice `training.record-expiring`) and announces each lapse once after the date (`training.record.lapsed`, notice `training.record-lapsed`). Once is kept by the columns `warned_at` and `lapse_announced_at`, set on the statement's predicate; each record is its own unit; a run takes at most 20 pages of 100 and the next run carries on. Lapsed is still read from the date: the row stays `awarded`.
- **Cut short.** Publishing a version that requires retraining enqueues the bulk-lane job `training.notify-holders`, which announces `training.record.cut-short` for each record it cut and tells the holders a page of 100 at a time (`training.record-cut-short`, which cannot be switched off), enqueuing itself for the next page.
- **A warning already sent** is not repeated when a version later cuts the record short; the cut-short notice says the new date.
- **Dates in messages** are written in words ("14 March 2027") by Training's `dayInWords`, since notice variables are text.
- **Not yet:** the weekly digest `training.send-digest`.

## Retention (part 2, TR-15), 29 November 2026

- **The daily task** `training.sweep-retention` (03:30) takes up to 200 training records and 200 pieces of evidence a run; each run is one unit and safe to repeat, and the next run takes the rest (`server/retention.ts`).
- **Training records** past `retention_due_at` that are no longer current (superseded, revoked, or lapsed) are detached from their person (Matt's ruling of 29 November 2026): the record and the sign-offs it lists move to the one anonymous account, `ANONYMOUS_ACCOUNT` in the kit, and `direct_reason`, `revoke_note` and the sign-offs' notes become "[removed]". Counts and course history still add up, and the record reads "Former member". A sign-off that a current record still lists stays with its person, and a current record is never touched. How long records are kept stays the theatre's choice, `training.retention.records` (three years by default, up to ten), so a theatre whose alumni come back to train people can keep them longer.
- **The kit change.** Sign-offs are append-only, so their `account_id` is declared `detachable`, and the update trigger lets it change to the anonymous account and nothing else. The one-awarded-per-person index is now `training_records_awarded_person` and leaves the anonymous account out, since it holds many people's lapsed records of one course. Migration `training-records-detached`.
- **Evidence a sign-off points to** cannot be deleted, since the sign-off is append-only and keeps its reference. Once every training record listing that sign-off has ended at least `training.retention.evidence` ago, the evidence is anonymised instead: its file is deleted through core's file store, its details are cleared, the issuer and statement (which its kind requires) become "[removed]", and the new column `anonymised_at` is set. The day it was issued stays, because a certificate's row must have one. The person's own list (M5) leaves anonymised evidence out.
- **Evidence turned down or withdrawn** that earned no sign-off is deleted, with its file, once `training.retention.evidence` has passed since it was decided or withdrawn. The spec counts evidence's time from the end of the record it earned; this evidence earned none, so it counts from its last change.
- **Audit.** Each record and piece of evidence the sweep changes gets an entry (`update` or `delete`, detail `retention`). Anonymised evidence also moves to the anonymous account.
- **Deviations.** Evidence earned by a sign-off is anonymised rather than deleted, as above. The console lists of records (K5, K7) are not yet taught to leave the anonymous account out.
- **Not yet:** evidence still waiting, or verified on a course not yet complete, is kept until it earns a record. Places, session trainers, lesson progress and quiz attempts are swept as of 30 November 2026 (below).

## The members' area: learning (M1 to M6, M12), 24 November 2026

- **Navigation.** One entry, `training.home` ("Training", `/members/training`, shown with `training.course.view`). The teaching entry is described below.
- **M1 Training** (`/members/training`) reads `GET /api/training/me`: the latest record per course that a version has not replaced, each with its status word and, when it has lapsed, is expiring or ends early, the next published session still taking sign-ups; the person's places; courses part-way through (live courses with any sign-off counted, part of a step done several times included, that are not complete and not held now); and their latest evidence on each step that was not approved. Its cards run lapsed, ending, not approved, places, then part-way through; then "What you hold".
- **M2 Courses** (`/members/training/courses`) reads `GET /api/training/catalogue`: live courses only, each with its ways to learn (rule W1) and the person's status with steps done of steps needed. It filters by category (only those live courses use), by a way to learn and by "Only ones I do not hold", all kept in the address, and names each course's category beside its ways to learn.
- **M3 A course** (`/members/training/courses/<slug>`) reads `GET /api/training/me/courses/<slug>`, which refuses a course that is not published or has no live version (`training.course.not-found`, 404). A course counts as in progress once the person has any sign-off counted on it or holds a place on one of its sessions. Each step carries its action by kind: a session step names the person's own place on a session to come and links to it, or else points to the Sessions tab, a practical step says a trainer signs it off, reading opens the material and confirms it, a lesson or quiz says how far the person is and opens its screen (M10, M11), a certificate or declaration opens its panel or shows it waiting or why it was not approved, and an activity step names what counts. A declaration whose step has its own questions is sent from M12 (below). The tabs are Steps, Sessions (published sessions to come) and What changed (every published version with its note).
- **M4 A session** (`/members/training/sessions/<id>`) reads the session route, which now also answers the course's address and `times`: when sign-up closes, until when the person may cancel (the start, for a place that came up from the waiting list), whether the waiting list is on, the person's place in line, and the course's next published session for a full one.
- **M5 My training** (`/members/training/mine`) lists every training record the person has held, with its standing and dates, and the evidence they sent with its state and any reason; waiting evidence can be withdrawn there. "Add a certificate" opens the courses learnt from outside, since a certificate is sent against a course's step.
- **M6 and M12** are one panel over M3. The file is uploaded first and the evidence sent with it; while core is still checking the file the panel asks again a few times before showing the refusal.
- **My account** has a Training section (TR-07, 1 December 2026): the `core.account-section` contribution `training.mine`, shown with `training.course.view` to someone who has held a training record (count `training.records-held`). Its card names the courses held now, says how many expire soon or have lapsed, and opens M5. M1's members' home card is "Training's home cards" below.
- **Not yet:** the help pages under `docs/members/`.

## The members' area: teaching (M7 to M9, TR-45), 24 November 2026

- **Navigation.** A second entry, `training.teach` ("Teaching", `/members/training/teaching`), shown with a new ability `training.teaching.view`. It is impliable and comes with `training.sign-off.record` or `training.session.run` at any reach, so a trainer named on one course sees it without a grant over the whole module. It implies `training.course.view`.
- **M7 Teaching** reads `GET /api/training/teaching`: the live courses the person trains (where they may record sign-offs), sessions of those courses to mark (started, inside the marking window, with how many places are still unmarked), sessions coming up, people part-way through (at most 30, newest progress first), and people who have used their quiz tries and are waiting for the next one, each with "Allow another try" (TR-45). Someone who may teach but trains no live course sees an empty state; someone with no teaching ability is refused. "Sign someone off" shows when a course they train has practical steps.
- **M8 A session's attendance** (`/members/training/teaching/sessions/<id>`) lists every counted place with "Here" and "Not here". A mark is changed with "Change", which flips it; a mark is not taken back to unmarked, since the server keeps no such state. "Add someone" adds a walk-in found with the person picker or by name and an optional address (a new account is made from those), given a place and marked here in one act. "Close attendance" is offered once every place is marked, and returns to M7. Before the session starts the page says marking opens when it starts.
- **M9 Sign someone off** (`/members/training/teaching/sign-off`) chooses one of the person's courses, a person (the search is `GET /api/training/teaching/people`, at least three letters, under `training.teaching.view`), the practical steps to sign off with how far the person is on each (`GET /api/training/teaching/progress`), the day (today or earlier) and an optional note. Each step is one sign-off; the toast's Undo voids them with a note saying they were undone straight after.
- **Shadowed shifts this week (1 December 2026).** M7 lists, for information, activity sign-offs on the courses the person trains whose shift fell on or after the first day of the theatre's week (`core.organisation.week-start`), newest first, at most 30 a course, voided ones left out.

## The console: courses (K1, K2), 24 November 2026

- **Navigation.** `training.courses` ("Courses", `/console/training/courses`, shown with `training.course.manage`) in core's Training group, everyday section. The group's label is core's.
- **K1 Courses** reads `GET /api/training/console/courses`, a declared list (`training.courses`): title, state, ways to learn (TR-38: the words of rule W1 from the live version's step kinds, "No steps yet" before one is published, and a filter by a way to learn), live version (and whether the next is in preparation), holders (people with an awarded record still in force) and those lapsing within `training.records.warn-before`. Views: In use (the default), Retired and All. Search is by title, applied by the route. "New course" opens a dialogue (title, summary, whether it lapses and after how long, self sign-up) and goes to the new course.
- **K2 A course** reads the course route, which now also answers `overview` for a manager (holders, lapsing and the next session not yet started) and each trainer's `name`. The summary strip shows the live version, how long training lasts, holders, those lapsing and the next session. The primary action is "Publish" while a version is in preparation (quieter, with a hint, until it has a step) and otherwise "Edit steps", which starts the next version first. The menu holds Edit details, Edit steps, and Retire (with Undo) or Bring back. Tabs: Steps (the version in preparation, or else the live one), Versions, Trainers (add with the person picker, through `GET /api/training/console/people` under `training.course.manage`; take off with Undo) and, for a manager, Forms (Forms' own slot panels for `training.quiz` and `training.declaration`). History is the record page's own panel.
- **Publishing** asks, after the first version, whether training already held still counts or holders must retrain, with the holder count, and an optional note of what changed. It says that publishing cannot be undone.
- **The step editor** (`/console/training/courses/<id>/steps`) holds the steps of the version in preparation as drafts: each is added or changed in a dialogue (its kind fixed once saved; title; the fields its kind needs; whether it counts for a first award, a renewal or both; and "This step has changed" for a saved one), moved by dragging its handle or from its menu, and removed. "Save steps" sends them all and returns to the course. A quiz or a declaration picks from the forms attached on the Forms tab; an activity step picks a source and its own picker when the source has one.
- **Not yet:** K2's Sessions and People tabs (with K3 to K5).
- **"Create a quiz" (TR-42, 1 December 2026).** Training contributes the template `training.quiz` to `forms.template` ("Training quiz": three example questions with an answer key, a pass mark of 3 and answers kept for 365 days), suited to the slot `training.quiz`, so it is also offered first by "New form" on the course's Forms tab. In the step editor a quiz step has "Create a quiz" beside its form picker: it starts a form named "<course> quiz" from the template, publishes it as it stands, attaches it to the course for signed-in people, picks it for the step, and opens it in the builder's layer over the step editor, since its questions are examples to replace. "Edit the form" opens the chosen form (a quiz's or a declaration's) in the same layer without losing unsaved steps; when the layer closes the forms to choose from are read again and focus returns to "Edit the form" (form builder, part 17). Each call needs the person's own forms abilities (create, publish); a refusal is shown as a message and the step is left as it was.
- **Results (1 December 2026).** K2 has a Results tab for a manager when the live version has a quiz, read from `GET /api/training/courses/<id>/results` (`training.course.manage` on the course). Each quiz on the live version shows its tries, the people who tried, the share who passed at their first try, and the people who have used their tries (as M7 finds them, at most 30), each with "Allow another try".

## The console: sessions (K3, K4), 24 November 2026

- **K3 Sessions** (`/console/training/sessions`, list `training.sessions`, route `GET /api/training/console/sessions`) is open to whoever holds `training.session.manage` or `training.place.manage`. Each row shows when, the course (and the session's own name), where, places taken of capacity, those waiting and the state. Views: Upcoming (the default), Needs marking (published, over, attendance still open), Past, Cancelled and All; filters by course, when and state; search by course or session name. The menu entry counts sessions needing marking (`training.sessions-unmarked`) for session managers.
- **New session** (on K3, and on K2's new Sessions tab for a live course) asks for the course, an optional name, start and end, one of the theatre's own spaces (an outside room is booked through the room manager and described in "Where to go"), places (the theatre's default until changed) and whether only staff give places. `GET /api/training/console/session-options` supplies live courses, the managed spaces, the default and whether the reader may create. A new session opens on K4, unpublished.
- **K4 A session** (`/console/training/sessions/<id>`) shows the course, when, where, places taken, those waiting and the trainers above the tabs Places, Waiting list and, once it has started, Attendance (M8's marking, walk-ins and "Close attendance"). Its primary action is "Publish" for a draft, then "Add a person", which searches through `GET /api/training/sessions/<id>/people` (`training.place.manage` on the session) and joins the waiting list when full. Giving someone else a place now needs `training.place.manage` alone, not `training.place.book` as well. The menu holds "Edit details" before it starts and "Cancel session", whose dialogue names how many with a place and waiting will be told and needs a reason. A place or a waiting entry can be taken away before the start, after a confirmation.
- **Not yet:** choosing a session's own trainers (it uses the course's), and the availability target that opens K3 with a time filled in.

## The console: competencies and evidence (K8, K9), 24 November 2026

- **Setup step.** `training.first-course` ("Add your first course", optional, `/console/training/courses`) on "Get your theatre ready", done once a course is live; a drafted course does not count. It is a link only: the online induction (a lesson and a quiz) that part 5 says it offers as an example to copy is not built (see "Not built").
- **Navigation.** `training.competencies` ("Competencies", `/admin/modules/training/competencies`, setup section, shown with `training.competency.manage`) and `training.evidence` ("Evidence to check", `/console/training/evidence`, everyday section, shown with `training.evidence.verify`). The evidence entry counts what waits for the reader (`training.evidence-waiting`).
- **K8 Competencies** reads `GET /api/training/console/competencies`, a declared list (`training.competencies`): title, the courses its routes use, how many hold it now and the state. Views: Active (the default), Retired and All. "New competency" asks for a title and a description and opens the new competency.
- **K8 A competency** shows its routes and how many hold it now. The primary action is "Edit routes"; the menu holds Edit details, and Make active or Retire (with Undo).
- **The routes editor** (`/admin/modules/training/competencies/<id>/routes`) holds the routes as drafts: each is added or changed in a dialogue (a name, then what it needs, picked from courses not retired and from what other modules recognise, through `GET /api/training/competencies/route-options` under `training.competency.manage`), moved by dragging or from its menu, and removed. "Save routes" sends them all, returns to the competency and says how many held it before and after.
- **K9 Evidence to check** lists the evidence waiting for the reader, filtered by kind, each naming the person (the evidence route now answers `person`). "Check" opens a panel with the facts sent, the file or link, a warning when a certificate names a qualification the step does not list, "Verify", and "Not approved" with a reason.
- **Not yet:** a preview of how many would hold the competency before the routes are saved (the count comes after).

## The console: people, a person's training and the matrix (K5 to K7), 28 November 2026

- **Navigation.** `training.people` ("People", `/console/training/people`, everyday section, shown with `training.record.view`). The matrix sits under it.
- **K5 People** reads `GET /api/training/console/records`, a declared list (`training.records`). It shows one row per person and course, the latest training record a later one has not replaced, with the person, course, standing (Current, Expires soon, Ends early, Lapsed or Revoked), awarded and expires. Views: Held (the default, soonest to lapse first), Lapsing (held and lapsing within 30 days), Lapsed, Revoked and All. Filters: course, competency (the courses its active routes name), standing, and lapsing within 30, 60 or 90 days. These are choices to filter by, not a setting. Filtered by a competency, a "Held through" column names the way each person holds it, the first held route by position (R11), from the same verdicts hosts ask for; it is empty for someone who does not hold it. A person is found by name or address through Identity's `findAccounts`. A row opens the person's Training tab. "Matrix" opens K7. Its filters come from `GET /api/training/console/records/options`.
- **Export.** A new ability, `training.record.export` (site-wide only, privileged, implies `record.view`), offers K5's export (`GET /api/training/console/records/export`) and K7's (`GET /api/training/console/matrix/export`). Each export is a CSV file of what is filtered, every page up to the list's deepest row, written in the request and audited as an export. The spec's `training.build-export` job, which builds the file in the background and stores it through Files, is not built yet. It is needed once a theatre's list outgrows a request.
- **K7 Matrix** (`/console/training/matrix`, `GET /api/training/console/matrix`) has people down and active competencies across. The people are anyone with a training record of a course those competencies need, a page at a time. Each cell is a word and a shape: Held, Expires soon (held, with its end inside `training.records.warn-before`), Lapsed (not held, and the person's record of one of its courses lapsed) or Not held. Filters, kept in the address: a person, one competency, and lapsing within. A name opens the person's Training tab.
- **K6 A person's training** is the Training tab on the console's account page, a `core.record-tab` contribution (`training.account`) shown with `training.record.view`. It reads `GET /api/training/people/<id>/training`, which is audited as a read of the account. The tab shows competencies held (until when, and through which route), training records with their standing, courses part-way through and the evidence sent. "Award directly" is offered for the live courses where the reader holds `training.record.award`, and never on their own page; it is an outline button in the section's header, because the account page has its own primary. It asks for the course, a reason and, for a course that lapses, the last day it counts. "Revoke" sits in a record's menu where the reader holds `training.record.revoke`. Its dialogue names the person and the course, says it cannot be undone, and needs a code and a note.
- **K2's People tab**, for those with `training.record.view`, lists who holds the course now, soonest to lapse first, and links to K5 filtered by the course.
- **Not yet:** the export job, a team filter on the matrix (there is no team to filter by yet), and a person's sign-offs on K6.

## The members' area: lessons and quizzes (M10, M11), 28 November 2026

- **The address.** A lesson or quiz opens at `/members/training/courses/<slug>/steps/<step id>`, from the step's button on M3 ("Start the lesson", "Carry on", "Take the quiz") or M3's main action when it is the next step. Any other kind of step at that address says there is no such lesson or quiz.
- **M10 A lesson** shows one section at a time, opening on the first not yet reached, with "2 of 3" above its title and the section list in a drawer from "Sections" (reached, open or locked; an open one can be opened). Back is free. "Next" reaches the section (`POST …/sections/<id>/reached`) and moves on, "I've tried it" does the same on a practice section, and "Done" on the last signs the lesson off and returns to the course with "Lesson done".
- **Video.** A section's video is a "Watch the video" link to its address, with the caption note under it. An uploaded video plays in core's player (30 November, below).
- **Practice.** A practice section offers "Try it in practice" into `/practice/<scenario>` and back, when practice mode is on and the scenario is open to the person; otherwise it says "This practice isn't available at the moment. You can carry on." The practice link is an outline button, so "I've tried it" stays the section's one primary: moving on is the lesson's path.
- **M11 A quiz** fills the pinned form with the forms engine and sends it with "Send answers". The result shows the score, passed or not, and each question by its label with feedback where the step's `show_answers` allows; the quiz result now carries each question's `label`, and the quiz read carries `today` for the form's context. After a fail, "Try again" opens a fresh form while the limit allows; once the tries are used the screen says "You've used your 3 tries. You can try again from <when>, or ask a trainer for <course>." A quiz already passed says so.
- **M1's lesson and quiz cards (1 December 2026).** A course counts as part-way through once anything is signed off, a lesson section is reached or a quiz is tried. Each part-way course carries the first lesson not yet signed off with a section reached ("Carry on with Fire safety, 2 of 3 sections", to that lesson) and the first quiz not yet passed whose tries are used up, with when the next opens ("You can try Fire quiz again from 18:00", the date added when it is not today). The quiz card wins over the lesson card, which wins over the course's own "Carry on".

## The members' area: a competency (M13), 28 November 2026

- **M13 A competency** (`/members/training/competencies/<slug>`) is titled "How to become a <competency>", with its description, "Held" beside the title when the person holds it, and a line saying they hold it (until when) or that any one way is enough. Each active way is a card in order with "1 of 2" (or "Held") and its items: a tick for what the person has, "Held until <date>", the next session open for sign-up, or "Not recorded yet" for something another module records. A course not held has "Open", to its course page.
- **The main action** opens the next course of the nearest way: the one with the largest share already held, the earlier on a tie (`app/utils/nearest-way.ts`). It is absent once the competency is held.
- **My training** (M5) gains "What you can do": the competencies the person holds, each with until when and the way held by, linking to M13. `GET /api/training/me/competencies` now carries each competency's `title` and `slug`.
- **Not yet:** a host's refusal linking to M13 (the `how-to-get-it` journey) waits for the hosts that ask for competencies.

## The console: the lesson editor (K10), 28 November 2026

- **The address** is `/console/training/courses/<id>/steps/<step id>/lesson`, reached from a saved lesson step's menu on the step editor ("Write the lesson") or its "Lesson" button on K2's Steps tab. The step editor moved to `steps/index.vue` so the lesson editor can sit below it; its address is unchanged.
- **It reads** `GET /api/training/courses/<id>/steps/<step>/sections` under `training.course.manage`: the course, the step, its sections with `carried` for a section copied from an earlier version, and `editable`, true only while the step belongs to the version in preparation.
- **Editing** follows the step editor: the sections are drafts in a sortable list (drag by the handle, or the menu's up and down), each added or changed in a dialogue with its kind (text or practice), title, text in Markdown, a video address with where its captions are, or the practice scenario chosen from those practice mode offers. A copied section offers "This section has changed", so people part-way through reach it again (O5). A video address must be a full `https://` address. "Save" sends them all; there can be at most 30.
- **The preview** shows the chosen section (the one last kept, or picked with "Preview") as M10 draws it, in a frame the width of a phone.
- **A published version's** lesson is listed with a preview but no handles, menu or Save, under "This version is published, so its lesson cannot change."
- **Not yet:** nothing here. Images, uploads to Stream and the caption note check came on 30 November (below).

## Training's home cards, 28 November 2026

Five `core.home-card` contributions, each absent while its count is nought:

| Card | Home | Ability | Count | Says, and goes to |
| --- | --- | --- | --- | --- |
| `training.evidence` | console, today | `training.evidence.verify` | `training.evidence-waiting` | "4 certificates and declarations to check", to K9 |
| `training.sessions` | console, today | `training.session.manage` | `training.sessions-unmarked` | "2 sessions have attendance to mark", to K3's Needs marking view |
| `training.lapsing` | console, information | `training.record.view` | `training.lapsing-soon` (held records lapsing within K5's first window, 30 days) | "7 training records lapse in the next 30 days", to K5's Lapsing view |
| `training.mine` | members, information | `training.course.view` | `training.members-home` (M1's cards: lapsed or ending records, places, courses part-way, evidence turned down) | M1's most urgent card with its action, and "N more" to M1 |
| `training.teaching` | members, information | `training.teaching.view` | `training.teaching-waiting` (people part-way through the person's courses and sessions to mark) | "3 people are waiting for you to sign them off", to M7 |

The weekly digest (TR-26) stays later, as the stories say: the cards do its job for now.

## Availability: waiting lists and sessions from a found time (part 5), 29 November 2026

Training now also `uses: ['availability']` and contributes, without importing Availability's types:

- **`availability.group` `training.course-waiting:<courseId>`** (`server/contributions/availability.group/course-waiting.ts`): the people waiting for any published session of the course yet to start, planned for by those who manage its sessions.
- **`availability.target` `training.session`** (`server/contributions/availability.target/session.ts`): a time found for one course's waiting list becomes an unpublished session of that course (`createSession`, so P10 and the course's rules apply), for those who manage its sessions. Its capacity is the default.

### Where this differs

- **The ability is held per course.** Part 5 names `training.session.manage`; it is asked on the course, as the console asks it.
- **The chosen people are not listed on the draft.** Part 5 lists them for staff to add as places once published. They are the course's waiting list already, so staff offer them places from it once the session is published, and no second list is kept.

## Sessions in the personal calendar feed (C-70), 29 November 2026

Training contributes `core.calendar-feed` as `training.sessions` (`server/contributions/core.calendar-feed/sessions.ts`) and now requires the support module `calendar-feed`, so the feed is on while Training is.

- **Which sessions.** Published, cancelled and completed sessions overlapping the window where the person, through any merged account, holds a place or trains: the session's own trainers, or else the course's (as sessions already work). Unpublished sessions never appear.
- **Each event** is keyed by the session. The title is "Training: <course>", never the session's own title or anyone's name, and the location is the space's name, with the venue's when they differ. A booked, attended or absent place, or training it, is `confirmed`. A waiting place is `tentative` and shown free. A cancelled session, or the person's cancelled place, is `cancelled`, so subscribed calendars remove it. When the person holds several places on one session, the latest that is not cancelled counts.
- **Deviation.** The location is the space's name: spaces have no separate public name.

`tests/integration/calendar-feed.test.ts` covers places, trainers, the waiting list, the window and both kinds of cancelling.

## Quiz notices (TR-44, TR-45), 30 November 2026

- **`training.quiz-locked`** (topic `training.records`, can be switched off) goes once, with the failed attempt that uses the last try, and says when the next try opens: the oldest failure counted plus `retry_after`, in the theatre's time zone.
- **`training.quiz-allowance`** (cannot be switched off) goes when a trainer allows another try.
- The quiz's state now also carries `oldestFailAt`, the time of the oldest failure still counted.

## Figures for Reports (TR-51, REP-23), 30 November 2026

Training contributes the seven figures of part 5 to `core.measure`, all needing `training.record.view`, counted from its own tables with no names or accounts (`server/measures.ts`, `server/contributions/core.measure/`). A scope is answered `unsupported`: training belongs to no production, season or venue.

| Figure | Counts | By |
| --- | --- | --- |
| `training.holders` | People holding each active competency today (a level, answered only for a period reaching today) | competency |
| `training.lapsing` | Records still awarded whose date falls in the period | course, month |
| `training.completions` | Records awarded in the period | course, route kind, month |
| `training.session-attendance` | Places booked, attended or absent on sessions starting in the period | place outcome, course, month |
| `training.quiz-first-attempts` | Each account's first attempt at each quiz step | quiz step, month |
| `training.quiz-first-passes` | Those first attempts that passed | quiz step, month |
| `training.quiz-pass-rate` | First passes over first attempts | quiz step, month |

Months are calendar months of operating days. Its own breakdowns are labelled through `reports.key`: competency, course, quiz step (named with its course and version), route kind and place outcome. Two ready-made reports sit under Training on the Reports page: "Training this year" (completions, lapsing and places by course over the committee year) and "Who holds each competency".

- **Deviations.** A record's route kind is the way to learn of the step of the sign-off that completed it (the latest), or `direct` for a direct award, so each record counts once. A first attempt is per account, so a person with two merged accounts may count twice.

`tests/integration/measures.test.ts` covers each figure.

## Practice mode opens through a course (TR-58), 30 November 2026

Training declares the fact `training.practice-open` on Practice's record type `core.practice-scenario` (`server/facts/practice-open.ts`), and maps it to `core.practice.use` by default, so learners who follow a lesson's practice link are let in. It also contributes `core.practice-opener` (`server/contributions/core.practice-opener/training.ts`): the course and lesson that open each scenario to a person, their own record's or trained course's first and then any live course they may view, which the practice list names on each card (PM-12).

- **Who holds it for scenario X.** Whoever may view courses (`training.course.view`) while a live course's live version has a lesson with a practice section naming X; a trainer of such a course; or someone with a current training record, awarded under a version that named X, of a course still live. A course in preparation or retired opens nothing, and a newer version that drops X stops opening it except through records awarded under a version that named it.
- **Deviation.** The fact has no holders list: nothing asks who may practise a scenario.

`tests/integration/practice-open.test.ts` covers viewers, courses in preparation and retired, trainers, records and a version that drops the scenario, and the course and lesson the practice list names.

## Default access for members and rostered volunteers (part 6, TR-53), 30 November 2026

Training offers `training.course.view` and `training.place.book` to core's fact `core.member` and to Front of house's `front-of-house.rostered` through `factOffers`, so on a fresh install members, and anyone on a rota who is not a member, can take courses and book places. The rostered offer is made once both modules are on. The kit now lets a module offer abilities to a fact of a module it only `uses`.

- **Deviation.** The rows of part 6 for the roles `technical-manager` and `administrator` are not offered: the kit leaves alone a role whose key already exists, and other modules offer `technical-manager` first. Until roles can be extended, an Owner grants Training's managing abilities.

`tests/integration/defaults.test.ts` checks the three default mappings.

## Old attendance and quiz attempts (retention), 30 November 2026

Matt chose to detach these too, as with records, so session and quiz figures still add up.

- **The sweep.** The same daily task now also takes up to 200 of each, past `training.retention.attendance` (two years by default):
  - places on sessions that ended that long ago;
  - quiz attempts and allowances made that long ago.
- **What happens to them.** Each moves to the one anonymous account, and its note becomes "[removed]". The place's state is untouched, so a session's places taken and attendance stay true.
- **What stays.** A place or attempt that a sign-off still with its person points to stays with that person, until the sign-off itself is detached with its record.
- **Trainers and lesson progress.** Session trainers and lesson progress past the same period are detached to the anonymous account too, so a session still shows how many ran it and a lesson how many reached each step.
- **The index changes.** The one-place-per-person index is now `training_session_places_once_person`, and it leaves the anonymous account out. Trainers and lesson progress lose their composite primary keys for unique indexes `training_session_trainers_once` and `training_lesson_progress_once`, which leave the anonymous account out in the same way, so many people's old rows can share it. Migration `training-attendance-detached`.
- **Audit.** One `update` entry per session for its places and one for its trainers, one per course for its attempts, and one for lesson progress. Each carries the count and `retention`, and never a person.

## Evidence files and the person's data (TR-15), 30 November 2026

- **The download.** The `core.export-contributor` contribution `training.evidence-files` adds each evidence file the person sent that is still held, as `evidence/<evidence id>.<pdf, png, jpg or webp>` in Training's folder, titled with the course. The data-class registry already exports the evidence rows.
- **Erasure.** The `core.erasure-handler` contribution `training.evidence-files` deletes the person's evidence files at once through core's `discardFiles`, with no restore period: those of their evidence, and any they uploaded for evidence they never sent. Core's next files sweep removes the bytes. The registry clears the evidence's own details as before.

`tests/integration/evidence-files.test.ts` covers both.

## Lesson images (K10, TR-39), 30 November 2026

- **In a section's text.** A line `::image <file id>` is an image; the text around it is Markdown as before. K10's section dialogue has "Add an image": a PNG, JPEG or WebP picture and its description, both required, through the kit's `ImageLineDialog`. The line goes at the end of the text, and moving it moves the picture.
- **Where it is kept.** The picture is a file in core's slot `training.lesson-media`, owned by the course (`training.course`) and attached by `POST /api/training/courses/<id>/images` (`training.course.manage`), so a section carried into the next version keeps its images. Its access is `record`: Training's `core.file-access` contribution for `training.course` lets anyone who may view the course, or manage it, read it.
- **Checks.** Saving the sections refuses an image line that names anything but one of the course's own ready, described images (`training.section.image`).
- **How it is drawn.** The lesson read (M10) and the editor's read (K10) carry `images`, each named image's address and description. `TrainingLessonSection` draws the text between image lines as Markdown and each image full width with its description as alt text. The editor's preview shows an image added since the last save before Save.
- **Shared with Communications.** Communications' image dialogue became the kit's `ImageLineDialog`; its words that were not about email moved to core (`core.image-line.*`).

Integration tests: `layers/training/tests/integration/lesson-images.test.ts`. Unit tests: `layers/training/tests/unit/lesson-images.test.ts`.

## Uploaded lesson videos: upload, states and playback (TR-55, TR-56; VD1 to VD6, VD9), 30 November 2026

- **Settings and the token.** The four settings are in group `videos`: `training.videos.stream-account` (unset; exactly 32 characters, the account id), `max-duration` (30 minutes), `playback-for` (2 hours) and `delete-after` (90 days). They live on Training's **Videos** tab (`/admin/modules/training/videos`, `training.settings.manage`), with the Stream token in the shared keys form and the minutes stored. The token is the credential `TRAINING_STREAM_TOKEN` (part 6's `training.stream-token`), kept in core's credentials, never a Worker secret, and replacing or removing it asks first. The signing key is `TRAINING_STREAM_SIGNING_KEY`, made on the first upload and never shown.
- **The Stream calls** are in `server/stream.ts`, against `api.cloudflare.com` with the token: a direct upload address, a video's state, a signing key and the minutes stored. Errors carry Cloudflare's status and codes only. The transport is `server/calls/stream/transport.ts`, which tests swap with `setStreamFetch()`.
- **Uploading (VD1).** In K10's section dialogue, a section with no video address offers "Or upload a video" while the account and token are both set; otherwise a line points to the Videos tab (VD5). `POST /api/training/courses/<id>/videos` (`training.course.manage`, a version in preparation) asks Stream for a one-time address with `maxDurationSeconds` from the setting, `requireSignedURLs` and a one-hour expiry, writes a `training_videos` row in `uploading` and audits `training.video.uploaded`. The browser then sends the file straight to that address, showing how much has gone. The section keeps the video's id (`videoId`) in place of an address; a section may not have both (`training.section.two-videos`) or name another course's video (`training.section.video`). K10 asks people not to upload footage of anyone who can be recognised without their agreement (VD8).
- **States (VD2).** `POST /api/training/courses/<id>/videos/<video>/check` reads Stream for a video that has not settled and writes the new state: `pendingupload` is uploading (failed once its address has expired), `downloading`, `queued` and `inprogress` are processing, `ready` with `readyToStream` is ready, and `error` is failed with Stream's reason. K10 asks every five seconds for each unsettled video its sections name, and once on opening. The section's row and dialogue show the state.
- **Publishing (VD3, TR-03).** Publishing refuses a version with a video section, uploaded or embedded, that has no caption note (`training.video.caption-note`), and one whose uploaded video is not ready after reading Stream again (`training.video.not-ready`), each naming the section. K10's dialogue asks for the caption note whenever a section has a video.
- **Playback (VD4, VD5).** The lesson read (M10) and the editor's read (K10) carry `videos`: each named video's state and, when it is ready, a token for this viewer. The token is signed in the Worker (RS256, the key's id as `kid`, the video's uid as `sub`, expiring after `playback-for`), so no call to Stream is made per view. It goes to core's `VideoPlayer` as `{ host: 'stream', signedToken }`, and the lesson and editor pages call `useVideoFrames(['stream'])`. Without the account, the token or the signing key, or with Stream switched off in `core.video.player-hosts`, there is no token and the section says "This video can't be played at the moment. You can carry on." A removed video says "This video has been removed."
- **Carrying (VD6).** A carried section keeps its video; marking it changed and uploading another gives the new version its own.
- **The player hosts.** Saving the account switches Stream on in `core.video.player-hosts` (the listener `stream-host`). Clearing it leaves the list alone.
- **Minutes stored (VD9).** `GET /api/training/videos/usage` reads Stream's storage use for the Videos tab: the minutes and videos stored, or that it is not set up or did not answer.
- **Deviations.** `playback-for` is `staff`, not `internal`: the kit has no internal audience. The signing key is not cleared with the token; it is kept with the account it was made for, unused while the token is unset, and a new one is made on the next upload when the account changes. Uploads use Stream's basic form upload, which takes files up to 200 MB; resumable uploads for larger files are not built. Embedded videos are still a "Watch the video" link, not core's player.
- **Not yet:** nothing here; deleting videos (TR-57) came the same day (below).

Integration tests: `layers/training/tests/integration/stream-videos.test.ts` (video-upload-direct, video-not-ready, video-playback-gated, video-unavailable, video-carry). Unit tests: `layers/training/tests/unit/video-playback.test.ts` (video.token, video.states).

## Deleting uploaded videos (TR-57; VD7, VD8), 30 November 2026

- **The daily sweep** (`training.sweep-videos`, 03:45, `server/video-sweep.ts`) first reads Stream again for videos still uploading or processing, so an upload whose address expired becomes failed. It then deletes from Stream, and marks `deleted`, the videos no version needs: none of the versions whose lessons name it is in preparation, live, or the version a current training record was awarded under. A video a published version once used goes once `training.videos.delete-after` has passed since the last of those uses ended, that is since the version was replaced or the last record awarded under it ended. A video no published version ever used goes at the next run, but not before it is a day old, so an upload not yet saved into a section is not taken from its author overnight. Each run takes a share of 50, the rows are marked set-wise, and each deletion is audited `training.video.deleted` with why (`unused`).
- **Deleting at once** (VD8). In K10, a section with an uploaded video has "Delete the video now" in its menu, on a published version's lesson too. The confirmation names the published versions that use it (`GET /api/training/courses/<id>/videos/<video>`) and says everyone taking them will see "This video has been removed". `POST …/videos/<video>/delete` (`training.course.manage`) refuses without `confirm` where a published version uses it (`training.video.confirm-needed`), deletes from Stream, marks the row and audits it (why `asked`). The section then shows "This video has been removed", and a version in preparation that still names it cannot be published until it is replaced.
- **Stream first.** Each video is deleted from Stream before its row is marked in the run's unit; Stream answering that it has no such video counts as deleted, so a run that fails to commit is put right by the next.
- **Erasure** (VD8). `uploaded_by` is an actor column: erasing the person leaves the video, and the column names the erased, nameless account, as every actor column does.

Integration tests: `layers/training/tests/integration/stream-videos.test.ts` (video-delete-unreferenced, video-delete-now, erasure-walk).

## Rows of the anonymous account in the console, 30 November 2026

Retention moves ended records, sign-offs and, from #1095, old places and session trainers to the one anonymous account. The console now shows those rows as what they are.

- **K5 People** lists each anonymised record as its own row, named "Former member (anonymised)" with no link. They are not folded into one "latest record per person", since each was a different person's. The person search never finds them, and the export names them the same way.
- **K2's People tab** names and links rows the same way (an anonymised record is never current, so it rarely appears there).
- **K7 Matrix** lists people only, so the anonymous account is left out, as before.
- **K4 A session** names anonymised places and trainers "Former member (anonymised)".
- The name and the rule live in core (`useAccountName()`, `core.people.former-member`), so other modules use the same words.

Integration tests: `layers/training/tests/integration/console-people.test.ts` ("records retention has detached").

## A declaration's own questions (M12, K9; TR-46, TR-47, E5), 1 December 2026

- **Asking.** `GET /api/training/courses/<id>/steps/<step>/declaration` (`training.course.view` on the course) answers the step's pinned form, through Forms' `slotFormVersion`, and `today` for its context. A step without questions, or not on the live version, is not found; a form no longer attached refuses `training.declaration.form-unavailable`.
- **M12** asks those questions below the statement and its fields, with Forms' own filler. Its last button, "Send for approval", checks the fields above, then sends the declaration with the answers; the panel's own button is not shown. Questions that cannot be loaded say so, and the declaration cannot be sent until they can.
- **K9** reads `GET /api/training/evidence/<id>/answers`, open to the person and to a verifier at the course (whose reading is audited, as opening the evidence is). It answers Forms' `slotResponseAnswers`: the answers against the version they were given on, with special-category answers restricted. The panel shows them under "Their answers".

`tests/integration/evidence.test.ts` covers both routes.

## Names and stories checked against the build, 1 December 2026

From the documentation correctness pass. The specs (Training records and this one) were corrected where a name was simply renamed; the rest is recorded here.

- **Renamed.** The Teaching menu's count is `training.teaching-waiting`, not `training.sign-offs-waiting`. The Stream credentials are `TRAINING_STREAM_TOKEN` and `TRAINING_STREAM_SIGNING_KEY` (part 6 called them `training.stream-token` and `training.stream-signing-key`). Making a quiz or declaration form needs Forms' `forms.form.create` and `forms.form.edit`; there is no `forms.form.manage`.
- **Withdrawn, and named in the specs only as withdrawn:** the form slot `training.knowledge-check`, the outcome action `training.sign-off-step`, the table `training_competency_courses` (replaced by routes) and the setting `training.lessons.video-hosts` (core's `core.video.player-hosts` instead).
- **Not built.** The job `training.build-export`: the K5 and K7 exports are built in the request (`GET /api/training/console/records/export`, `GET /api/training/console/matrix/export`), as other modules' exports are. The task `training.send-digest` and the notice `training.weekly-digest` (TR-26, later): `training.records.digest` is declared but nothing reads it. The notice `training.attendance-overdue`: sessions left unmarked are the console count `training.sessions-unmarked` and the Sessions home card instead. The file slot `training.step-material`: its column `material_file_id` is stored as sent, but no screen offers it. The form slot for questions at sign-up (`training.session-signup`, TR-33, later). The guard `core.delete-guard` on a space with a published future session. The online induction example on "Add your first course" (part 5, `core.setup-step`): deferred by week review ruling 15 (Matt, 10 December 2026) until Get your theatre ready offers templates elsewhere; the step links to the course list instead.
- **Stories with no id cited before:** TR-16 (warned before training lapses) is built in `server/lapsing.ts` and the daily `training.sweep-records`, with the notices `training.record-expiring` and `training.record-lapsed`, the members' home card `training.lapsing` and the count `training.lapsing-soon`; a verdict reads the record's dates, so a lapse holds whether or not the task ran. TR-24 (who holds what) is K5, `GET /api/training/console/records` and its export, with K6 as the Training tab on a person's account (`training.account`). TR-27 was withdrawn (TR-42 to TR-45 replace it), TR-28 is built as TR-49 (above), and TR-30 is a later story: this spec changes what it will offer, not its release.

## Review corrections (1 December 2026)

- **Evidence files (T2).** Uploading an evidence file now goes through core's `stageUpload`, as other
  modules' personal uploads do, rather than a copy of it. Sending evidence with a file checks that the
  sender uploaded that file, under the evidence id given; evidence sent with no file always gets a new
  id, whatever id the request carries. Sending attaches the file through core's `attachFile` (cross-module
  review, 5 December 2026), so Training writes nothing to `core_files` itself.
- **One piece waiting (T3).** "Already waiting to be checked" is now the predicate on the insert, so
  two pieces sent at once for one step leave one, and the other is refused with
  `training.evidence.waiting`.
- **The queue (T4)** reads each piece's person and course in the one statement and each distinct step
  once, instead of three reads a row.

## Notes for trainers, 5 December 2026

A course carries notes for trainers: how to run it, what to prepare, what to cover and what to look
for before signing anyone off. They are Markdown, up to 20,000 characters, in `training_courses.trainer_notes`.

- **Who sees them.** `GET /api/training/courses/:id/notes` answers the course's managers
  (`training.course.manage`) and anyone who runs its sessions or signs off its steps
  (`training.session.run` or `training.sign-off.record` at the course, which the course-trainer fact
  grants). Anyone else is refused with `core.access.denied`. The course itself (`GET /api/training/courses/:id`)
  never carries them, so learners cannot read them.
- **Who writes them.** `PUT /api/training/courses/:id/notes` with `{ notes }` (null clears them), for
  `training.course.manage`. They are not versioned with the steps: a change applies at once to every
  version. The audit records that the notes changed, not what they say.
- **Where they show.** K2 has a "Notes for trainers" tab for a manager or a trainer, where a manager
  edits them. M8 (marking attendance) shows them folded above the people, for whoever runs the session.

## Courses to take first, 5 December 2026

A course can name up to ten other courses worth holding before it, in order (`training_course_first`).
This replaces the old system's prerequisites, but as advice only: nothing is refused for want of them.

- **Choosing them.** K2's Steps tab has a "Courses to take first" section; a manager changes it with
  `PUT /api/training/courses/:id/first` and `{ courseIds }`. Each id must name another course, or the
  change is refused with `training.course.bad-first` and nothing changes. `GET` on the same address
  lists them; a draft course is listed only to managers.
- **Learners (M3)** see them above the tabs, each marked held or not yet taken (a current record of
  that course), with a link to it. `GET /api/training/me/courses/:slug` carries them as `first`.
- **Trainers (M8)** see who on the register has not taken which, from
  `GET /api/training/sessions/:id/first` (for those who run or manage the session only).

## Course categories, 5 December 2026

- **The vocabulary** `training.course-category` ("Course categories") is declared with five starting terms (Safety, Front of house, Technical, Stage management, Production), edited on Training's Lists tab in Admin. `GET /api/training/course-categories` gives the live terms to anyone with `training.course.view`.
- **Saving.** K1's "New course" and K2's "Edit details" offer the category, or none. The insert or update carries the predicate that the term is a live term of this vocabulary, so a retired term or another vocabulary's is refused `training.course.bad-category` (422 by the unit); a course keeps a category retired since it was given, as long as the change leaves it alone.
- **Lists.** K1 has a Category column and filter; M2 filters by category and names it on each course. The catalogue row carries `category: { id, label } | null`, labelled from retired terms too.

## Asking for a course and a course's length, 6 December 2026

From the third UI/UX pass's proposals. Both need the migration `training-course-requests`.

- **"Ask for this course" (M3).** Where the next step needs a session and none is planned, the primary
  action is "Ask for this course" (`POST /api/training/courses/:id/requests`, ability
  `training.place.book`). It writes one open request a person and course; asking again changes
  nothing, and asking while a session of the course is published and still to come is refused
  `training.course-request.session-open` (409). The course route answers `requestedAt`, and M3 then
  says "You asked for this course on ...". The line with no request now reads "No sessions are planned
  yet. Ask for this course and you will be told when the next one is."
- **The count.** M7's teaching route answers `requests: { courseId, title, slug, count }[]` for the
  courses the reader trains, shown under "Asked for"; K2's overview answers `requests`, shown as the
  fact "Asked for a session" while it is above nought.
- **Told when a session is published.** Publishing a session answers every open request for its course
  and sends each person `training.course-session-published` (email and inbox, linking to the session),
  in the publishing unit. A later session tells nobody again until someone asks again.
- **After a merge.** Requests alias on merge, so a person who asked under two accounts before they
  were merged keeps two open rows. The count and the message go by the survivor, not the row: K2 and
  M7 count distinct people, and publishing answers both rows but tells the person once (9 December
  2026). Undoing the merge leaves each account its own request.
- **A course's length (M2, M3).** `PUT /api/training/courses/:id/steps` takes an optional
  `durationMinutes` (1 to 6,000, or null to clear; left out, it stays) for the version in preparation,
  edited on K2's step editor. A course answers `durationMinutes` from its live version; M2 adds "About
  20 minutes" to the row's description and M3 a "Takes" fact. Whole hours read "About 2 hours".

## UI/UX pass (5 December 2026)

- **One session per session step (S6, amended).** Attendance signs off the person's next session step
  not yet met, rather than every session step at once. M3 gives the person's places to come to the
  unmet session steps in date order, so each session step names the place that will count for it,
  the first one without a place offers "Choose a session" with the next date, and the course's primary
  action reads "Book session 2" when the course has several. Its Sessions tab marks the person's own
  places.
- **In progress** now also counts a lesson section reached, a quiz tried, or evidence waiting to be
  checked, so an online course part-way through no longer says "Not started" on M2 and M3.
- **M1** puts urgent news (lapsed, running out, not approved) first as alerts, then lists "Coming up"
  (the person's places) and "Part-way through" (each course with how far, its next session and one
  "Carry on" that opens the lesson in progress or the course), then "What you hold" with a link to M5.
- **M2** says for a course not begun when it can be started: "Online, start any time", "Next session"
  with the date, or "No sessions planned". The catalogue now answers `nextSession` and `needsSession`.
- **M3** drops the "You" fact (the badge says it), shows "You hold this until ..." when held and "No
  sessions are planned yet" when the next step needs one, and shows the Sessions tab only for a course
  taught at sessions and What changed only once there is a second version.
- **M10 and M11 lead on.** Finishing a lesson goes straight to the next lesson or quiz not yet done; a
  passed quiz offers "Next: ..." the same way. When the step completes the course, the screen says
  "You now hold ...".
- **M4** tells someone who already holds the course so before they book; the session route answers
  `held`.
- **K1** shows the ways to learn of a course not yet published from its version in preparation. **K2**
  shows the Sessions tab and the next session only for a course taught at sessions. **K4**'s course
  fact links to the course.
- **Marking a whole register at once (T4).** `PUT /api/training/sessions/:id/attendance` writes every
  change set-wise: one statement for the places, one for the sign-offs, one for any voids, and the
  records earned (with their supersedes, events, audit and notices) as one set. Before, each place took
  several statements, and a register of more than about eight attended was refused as too large.
- **M10** shows a progress bar under "3 of 4". The section it opens on (the first not yet reached) is now
  worked out the same on the server as in the browser; before, the server always rendered the first.
- **M2** says "Start any time" for a course with no session to come to and no online step.

## UI/UX pass 3 proposals, 6 December 2026

- **Courses to take first, judged at the session (M4).** The session route answers `firstGaps`: each
  course to take first (not a draft) that the reader will not hold when the session starts, with
  `lapses` when they hold it now but it runs out before then. A course they have a booked place for at
  an earlier published session of it is not a gap. M4 shows them above the facts, as advice, while the
  person has no place or a booked or waiting one and does not hold the course itself.
- **Withdrawing evidence asks first (M5).** "Withdraw" opens a confirmation naming the certificate or
  declaration and saying it cannot be put back; there is still no Undo, because nothing on the server
  reverses a withdrawal.
