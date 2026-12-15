# 12. Build notes

What the build did where the specification left a choice, and what is still to come. Kept in step
with the code; a story listed here as not built is not built.

## The gate (PD-01 to PD-04)

Built: positions (`productions_positions`, seeded with part 2's fifteen when the module is switched
on, keyed by `seed_key` so switching it on again adds nothing), the team (`productions_team_members`),
the three facts, `listTeam` and `teamPositionsOf`, the Team tab on the production record and the
Positions page at `/admin/modules/productions/positions`.

- **The credit is written first, in the same unit.** `addMember` calls core's `addCredit` and then
  inserts the team row; core's guarded insert refusing (a retired credit section) refuses the whole
  unit, so there is never a team row without its credit.
- **`credit_id` is not a foreign key.** The kit's `col.ref` has no "on delete set null", and core
  must stay free to delete a credit. The column holds the id as text; reads join on it and treat a
  missing credit as none. PD-09's daily job re-creates one.
- **`share_contact` is internal, not personal.** It is a switch the person sets, not words about
  them, and a not-null boolean cannot be cleared on erasure. PD-08 builds the switch.
- **Role words.** A per-character position credits the character's name; any other credits the
  position's "Credited as" words, or its name. A position with no credit section credits under
  Production team.
- **Duplicates.** The same person in the same position while current refuses with
  `productions.already-on-team`, checked through the account scope so a merged person is one person.
  `listTeam` shows a merged person once per position.
- **Facts.** Current means `joined_on` has come and `left_on`, if set, is today or later, on a
  production that is not cancelled and whose last performance ended less than core's
  `core.programme.team-standing-after` ago (or that has none).
- **Picker.** The Add person slide-over searches people through `/api/productions/<id>/team/people`
  under `productions.team.manage`, as Front of house's rota does, rather than the site-wide search.

## The workspace and the schedule (PD-05, PD-06)

Built: My productions at `/members/productions` (in the members' menu for holders of
`productions.team.view`), the workspace at `/members/productions/<slug>` with Overview, Team and
Schedule, then every `productions.workspace-tab` contribution, and the two points.

- **Not found, not forbidden.** A workspace someone may not see answers 404, so a production's
  team cannot be found out by guessing slugs. A renamed production's old slug redirects.
- **`task.view` is declared now**, because the schedule needs it (part 6); the team-member fact
  suggests it. Tasks themselves come later.
- **The schedule's window** is today to half a year ahead unless `from` and `to` are given, as
  theatre-local dates. Productions' own performances are a contribution to its own point, by show day.
- **A source's `label` is a translation key**, shown when that source fails; the screen names it
  above the schedule instead of drawing its entries as empty.
- **Workspace tabs' labels** are `<module>.workspace-tabs.<name>.label`, as record tabs' are.
- The Overview shows my open tasks on the production (the first five, soonest first, ticked in
  place with Undo, and "All tasks" to the Tasks tab), the next three schedule entries with "Whole
  schedule", the show reports that want attention (late, then drafts) and the last one submitted, each
  opening on the Show reports tab, and the leads as "who to ask". The Team tab has no contact sheet
  until PD-08. A lead (`productions.team.manage`, `Workspace.canManage`) gets S1 itself on the
  workspace's Team tab, above the contact sheet, so a producer runs the team without the console.
- **My productions (S13)** lists my open tasks across every production I am on above the productions
  themselves, each with its production, overdue ones flagged, ticked in place with Undo
  (`useMyTasks`, reading each production's tasks page).

## Templates and tasks (PD-11 to PD-17)

- **Seeded template.** "Main house play" (seed key `main-house-play`) seeds once, after the
  positions, as the default for the theatre's own productions. Its twelve items are part 3's,
  owned by seeded positions where part 3 names one. The theatre edits it like any other.
- **Applying.** A template applies once per item: a second apply skips the items a production
  already has (unique on production and template item), so applying again after adding items adds
  only the new ones. Core announces no production being made, so a kind's default template applies
  itself when a production with no tasks gains its first scheduled performance (PD-12).
- **Dates.** An item's due date is its anchor's show day plus its offset: the first or last
  performance's operating day, or the day it was applied. Without performances, performance-anchored
  tasks wait undated. When performances are scheduled, moved or cancelled, every open task made from
  an item re-dates in one set-wise statement; a task whose date was typed (pinned), or that is done or
  not needed, stays put (PD-13). Clearing a typed date unpins the task, so it follows again.
- **Ticking.** The owner (the person, or anyone holding the owning position on this production)
  and the production's leads may tick. Two ticks at once record one; the second is refused as
  already closed. Reopening is for leads, and for whoever closed the task, so the toast's Undo
  works for them (PD-14, PD-15).
- **Closes when.** A reference names something a module knows (part 3). Productions and core close
  `team:<position>`, `core:published`, `core:poster` (on `core.production.updated`) and
  `box-office:on-sale` (on `box-office.performance.opened`). A reference is refused if it matches no
  pattern; one whose module is off is kept and shown as not available on the template, and closes
  nothing; a production's Tasks tab shows no rule chip for it, since the task is ticked by hand.
  `licence:*`, `reports:*`, `document:*` and `call:*` are accepted and wait for their stories or
  modules. A task closed by a reference reopens if it stops holding (the last holder leaves, the
  production is withdrawn), unless it was reopened by hand (PD-16, PD-17). A task added by hand, or
  given a new reference, whose reference already holds closes at once, as a template's does.
- **Screens.** Production templates are under Programme (`/admin/modules/productions/templates`, behind the cog on Productions); a
  template's items reorder by drag or with the handle and the arrow keys, and Rename on its page
  changes its name (`PATCH /api/productions/templates/<id>` with `name`). A production's Tasks tab
  (record tab and workspace) has the Open, Mine, Milestones and Done views, a search, a square box to
  tick with Undo, and a menu (also on right click) for not needed (with Undo), reopen and edit. Somebody who
  works tasks but does not run the production, and has an open one of their own, starts on Mine.
  The view, the search and the filters are kept in the address (`?view=`, `?q=`, `?department=`,
  `?owner=`, `?due=`), so Back, a reload and a shared link keep them; with no `view` named, the tab
  opens on that person's own default (Mine or Open), and choosing the default leaves `view` out.
- **Filters (PD-14).** Beside the search, Filters narrows any view by department (the production
  departments), owner (each position or person owning a task) and due: overdue, in the next seven
  days (the page sends today and the last day it reaches, so the screen does no date arithmetic), or
  no date. The view tabs' counts stay unfiltered.

## Reminders and the digest (PD-19)

- **Reminders.** `productions.remind-tasks` runs daily at 08:00. Each owner (the person named, or
  everyone holding the owning position on the production now) gets one `productions.task.reminder`
  listing every open dated task of theirs due by today plus `productions.tasks.remind-before`,
  overdue ones included, so an overdue task is mentioned each day until it is ticked. The dedupe
  key is the day, so a second run that day writes nothing. A setting of 0 days sends none.
- **Digest.** `productions.send-digest` also runs daily at 08:00 and sends only on the settings'
  days (every day, the weekly day, or never). Each lead of a current production gets one
  `productions.task.digest` covering all the productions they lead: per production, what is
  overdue and what is coming before the next digest plus the reminder period. A lead with nothing
  to report gets nothing.
- Only productions whose team is still current (core's standing period) are reminded of.
- `productions.tasks.digest-day` is always shown on the settings page; the kit has no way yet to
  show a setting only for one value of another.

## Rights holders and licences (PD-20 to PD-22)

- **Rights holders** (`/admin/modules/productions/rights-holders`) take `productions.licence.manage` held
  across the site or the module: the kit answers an ability on `core.production` with no record only
  from such a grant, so a lead whose licence.manage comes from one production does not see the list.
  The table's subject is its licensing address (`{ email: 'licensing_email' }`), so staff find it
  for a data request by the address, as part 2 says; the address is cleared on erasure.
- **Life cycle.** Each step is claimed on the state it starts from, so two presses record one and
  the second is told the licence has moved on. Apply runs from to apply or refused; grant from to
  apply or applied (an unrecorded application date takes the decision's); refuse from applied;
  withdraw from any state but not needed; not needed from to apply. Granting checks the fee
  columns the basis needs and names the missing ones. Fee lines, the publish guard and the return
  come with PD-23 to PD-26.
- **Return due date.** A granted royalty licence's `return_due_on` is the last scheduled or completed
  performance's show day plus `productions.rights.return-due-after`, set on grant, on a terms change
  and whenever performances change. A typed date pins it (`return_due_pinned`, a column part 2 does
  not list, added so a typed date survives).
- **Term checks** are read live for granted licences: more performances than licensed, any outside
  the licensed dates, any over the seat limit. They show on the licence; the readiness line comes
  with PD-34.
- **licence:secured** holds when a licence stands (not withdrawn) and every standing one is granted,
  not needed or held by the company; **licence:return-sent** also needs every granted royalty licence's
  return sent. Productions announces `productions.licence.state-changed` and hears it itself, so
  the tasks settle from the committed state.
- **Screens.** The Rights tab (record tab and workspace) opens with whether the rights are secured
  and Add licence, then gives each licence a section of its own with its state, next step, terms,
  warnings and the billing line as the public will see it; its fees, materials and return are titled
  groups within it. Licences (`/console/programme/licences`) lists every licence, needing action
  first, with its state as a badge, filtered by state or with a return outstanding; both filters
  are in the address.

## Licence money: fees, materials, the return and billing (PD-24 to PD-27)

- **Fees.** Granting makes the fee lines: a flat fee due on the date typed in the grant dialog (the
  grant date when none is typed), and for a performance-based basis one estimated royalty line due
  with the return. Deposits, advances, materials hire and other fees are typed by hand. A line is
  settled, unsettled or withdrawn from its row menu; withdrawing the licence withdraws its open
  lines. An estimated line cannot be retyped: it follows the box office until the return is sent.
  `productions.licence.fee-due` and `fee-withdrawn` are announced for Budgets and Invoicing to hear.
- **Royalty.** Per performance: the figure times the rate, rounded half up to the penny, raised to the
  minimum for `royalty-with-minimum`; `per-performance` is the flat amount for each one. The
  `estimate-royalties` task (04:30 daily) refreshes every open estimate from the live figures and
  announces only when an amount or due date changes.
- **The return** shows after the last performance: tickets (Box office's `tickets-sold`), the
  figure the licence names and the royalty for each one. Where the box office has no figure (it is
  off, or the performance was sold elsewhere) the figure is typed. Marking it sent fixes the snapshot,
  makes the royalty line final at the true amount and closes `licence:return-sent`. With Reports on, the
  ready-made report `productions.licensing-return` (area money, scope production, by performance) shows
  Box office's tickets sold, the licensed figure and the royalty for each performance, with totals.
- **Materials.** Hired scripts and scores with how many, received, due back, returned and deposit.
  Those not yet returned show on the production's schedule on the day they are due back.
- **Billing wording** (PD-27) reaches the public page through core's `core.public-lines` point, at the
  placement the licence names.

## The publish guard (PD-23)

- Core's publish now runs `core.change-guard` with the change `publish`, after its own rules pass
  (agreed with Integration, 28 November). Productions refuses only an own production, only when
  `productions.rights.publish-without-licence` is refuse, naming each licence not granted, or saying
  none is recorded, with a link to the Rights tab. Visiting, hire and event productions are never stopped.
- The "Rights secured" readiness line shows on every own production and is needed in both modes, as
  the story says; part 5's "needed when refuse" is read as the refusal itself.

## Show reports (PD-28 to PD-33)

- **One per performance**, made by the first write (a time, the summary or a note) or the first Front
  of house timing heard; a second start changes nothing. Never for a cancelled performance.
  `started_by` is nullable, a column part 2 says is not null: a report Front of house's timing started
  has no writer yet.
- **Fixed after submit** by conditional writes rather than triggers, as Front of house's night report
  does: every write to a report, its timings or its notes is claimed on the report still being a draft,
  so a submitted one refuses with `productions.report.submitted`. The kit's migration generator writes
  append-only triggers but no others, and a trigger written by hand would be lost the next time a
  stacked migration is regenerated. Notes are append-only by trigger, as part 2 says.
- **Timings.** The report screens record act up and down, holds and a show stop; the first five kinds
  wait for the show call. Each moment is once per act (holds repeat). The next expected one is a tap
  away: an outline button on the console's report, where Submit is the one primary, and a large
  solid one in Live, where the tap is the job. Changing a time makes it typed.
- **Front of house's timings (PD-29, with FH-53).** Front of house now announces
  `front-of-house.timing.recorded` { performanceId, timingId, kind, at } on record and correction.
  Curtain up fills act 1 up, the interval act 1 down and act 2 up, curtain down the last act up's down;
  a correction moves a prefill only while it is still Front of house's.
- **Submit** needs act 1 up and the last act down, or a show stop, and says what is missing. The
  button is never disabled for that: pressing it early names what is still to record, beside it. It fixes
  the snapshot: the house count (Box office's `admitted`, or typed), each act's running time less
  holds, and each interval. Each action note becomes a task for its department with no owner, due on
  the next performance's show day or the day after the last, pointing back at its note.
  `reports:all-submitted` closes once every performance is over and each has a submitted report;
  a cancelled performance, or a draft date that was never scheduled, does not count.
- **Sending round.** On submit when `productions.reports.auto-distribute` is on, else by hand once.
  Everyone holding `productions.report.view` on the performance is told, each with their own
  departments' notes first; with `visible-to-team` set to leads and stage management, plain team
  members are left out and refused on reading.
- **The chase** (daily 10:00) tells a report's writer, or the production's stage management when no one
  has started it, once, on the day it falls due after `productions.reports.due-after`. The console list
  keeps showing it as late.
- **Screens.** S6 is the show report in the Reports tab of core's performance page
  (`/console/programme/performances/<performance>`), drawn above Front of house's night report (UI-48;
  an old `?tab=productions.show-report` link opens Reports), and also its own page,
  `/console/programme/show-reports/<performance>`, reached from the production's Show reports tab
  (S5) and from Show reports (S8, outstanding and late). The workspace has a Show reports tab (S18)
  that opens a report in place. The facts reach a production's performances, so stage management
  write and submit by fact.

## The show report on the night (PD-30)

- `/live/show-report` lists tonight's performances whose report the person writes;
  `/live/show-report/<performance>` is S20. Taps and notes go through live mode's queue, each with its
  own id as the idempotency key, so a batch sent twice writes once; a write the server refuses is
  said once and dropped, so one refusal never holds the rest back. Submit waits until nothing is queued,
  and says so under the button. The note's department and words are labelled fields; Add a note pressed
  with nothing written says the note is needed rather than staying greyed out.
- Practice: scenario `productions.show-report` with sample set `productions.show-report` (curtain up
  from front of house and two notes, one an action) and checks for the act times and the submit.
- The offline replay test of part 8 is `tests/e2e/productions-show-report-offline.spec.ts`: three
  taps and a note made offline, then reconnecting, write each once and in order, and a reload sends
  nothing again.

## The team's extras (PD-07 to PD-10)

- **Credited people (PD-07).** The People tab (UI-47) and the workspace's team offer accounts with a core credit on the production and no
  current team row, matching a position whose credit words or name equal the credit's role (never a
  per-character one). Add opens the team dialog with that position; the add sends `creditId`, and the
  team row adopts that credit rather than writing a second. A credit another current row holds, or one
  that is not this person's, refuses `productions.team.credit-taken`.
- **The contact sheet (PD-08).** `PUT /api/productions/<id>/team/sharing` sets `share_contact` on the
  caller's own current rows only; someone not on the team is refused. `GET .../team/contacts` reads
  email (`addressesFor`, members side) and phone (core's new `phonesFor`) as it is drawn, for sharers
  only. The setting `productions.team.contact-sheet` (on by default) off hides every contact.
- **Keeping the credit (PD-09).** The daily task `productions.restore-credits` (04:45) gives each
  current member whose core credit is gone a hidden one, worded as their position reads, and points
  the row at it. Outside a request it needs the site address recorded, as every core credit does.
- **Telling the person (PD-10).** Adding someone sends `productions.team.added` (email and inbox),
  unless they added themselves. The events `productions.team-member.added` and `.left` carry ids only.

## Training needed for a position (PD-42)

- S10's position dialog has "Requires training" (up to five), offered from Training's
  `core.requirement` options; with Training off the field is hidden and stored refs read "Not checked".
- The check runs as it is drawn, not stored: the team read asks `requirements.check` for every current
  member of a position with refs, at the later of now and the production's first performance, with
  `whenUnavailable: 'met'`, and leads see "Training needed" with the source's reasons under the row
  (written out, not a tooltip, so a phone and a keyboard read them too). Because nothing
  is stored, Training's record events need no listener: the next read is the re-check. The first
  rehearsal call joins the "later of" once Rehearsals exists.
- The add and change forms ask `GET /api/productions/<id>/team/training` when the person or position
  changes and warn under the position field with the reasons and the source's remedy link. The save
  is never refused.
- A fix found on the way: the position patch no longer carries the create defaults, so archiving or
  sorting a position leaves its lead, per-character and requirements as they were.

## Productions on the console (PD-34)

- Readiness lines on a production, beside "Rights secured": "Licence terms fit the performances" (only
  with a granted licence), "A stage manager is on the team", and "Show reports submitted" (only once
  the last performance has ended). None is needed for publishing.
- Home cards: tasks overdue (console, overdue), show reports still to submit (console, today) and
  tonight's show report still to write (Tonight), each counted over the productions the person may
  read. The palette's quick action "Write tonight's show report" opens `/live/show-report`.
- Columns on the console's productions list: Rights (own productions), Tasks overdue and Next
  milestone, from one `GET /api/productions/columns` for the page, each cell only where the person
  holds the column's ability on that production.
- Figures: `productions.show-reports-submitted` and `-late` (sum, by the performance's keys),
  `productions.tasks-overdue` (level, by production), `productions.licences` (level, by production and
  `productions.licence-state`), `productions.royalty-due` (money, by performance and production) and
  `productions.licensed-figure` (money, by performance and production). By production alone, royalty
  due sums the royalty fee lines not withdrawn, as the daily estimate leaves them; with performance it
  is each performance's royalty on the return, and the licensed figure is the figure the licence names,
  both from the sent return's snapshot once sent and from the live figures until then (PD-26).
- The performance's Show report tab is `core.record-tab` `productions.show-report` on `core.performance`,
  under `productions.report.view`, showing the same report as S6's own page.
## Availability's groups (part 4)

- **Three contributions** to `availability.group`, one prefix each:
  - `productions.team:<production>`: the whole current team.
  - `productions.department:<production>:<department slug>`: one department of the team.
  - `productions.position:<production>:<position id>`: one position on the team.
  They live in `server/groups.ts` and `server/contributions/availability.group/`. Productions lists Availability in `uses`, so the groups appear only while it is on.
- **Members** are the current team (no leaving date) of a current production, as a subquery, with a merged person given as their survivor. `members()` returns a promise, since the standing period is a setting.
- **"Non-archived".** Core productions have no archived state. The picker, a person's own groups and the members therefore all take the team facts' reading of a current production: not cancelled or withdrawn, and within `core.programme.team-standing-after` of its last performance (or with none yet). A production past that period has no members, so a request or plan made earlier stops reaching its old team.
- **Who may plan.** A current lead on the production (the `productions.team-lead` fact), or a holder of `productions.team.manage` on it.
- **Listing.** A planner's picker lists every production with a current team they may plan for. A person's own groups name "The production's leads" as who plans for them.
- **Labels.** A team is the production's title; a department or position is the title and its name, such as "Hamlet: Lighting".
- **Tests.** `layers/productions/tests/integration/groups.test.ts`.

## Documents in Governance's register (part 5, PD-18 in part)

- Productions declares two `governance.document-kind`s on `core.production`: `productions.risk-assessment` (required, signed off under `productions.risk-assessment.sign-off` by someone other than whoever filed it, never reviewed, filed by `productions.task.manage`) and `productions.licence-agreement` (no sign-off, not required, filed by `productions.licence.manage`). Governance draws the Documents tab and the readiness line for the required one.
- `productions.risk-assessment.sign-off` is privileged, as part 6 says. The `technical-manager` preset holds it with `position.manage`, `template.manage` and `report.view`; the key is shared with Spaces' and Festival's presets of the same name.
- The listener `follow-documents` closes tasks carrying `document:<kind>` when Governance announces `governance.document.signed-off` for a document on the production, and reopens only what it closed on `governance.document.lapsed`. Governance is a soft dependency (`uses`), so with it off a `document:` task shows as not available and never closes.

## Returns and materials due back (PD-25, part 5)

- **Royalty returns.** The daily 08:00 task also sends `productions.licence.return-due` to every holder of `productions.licence.manage` on the production, three days before a granted royalty licence's return is due and again on the day, until it is marked sent. One message per person, licence and day.
- **Hired materials.** The same task sends `productions.materials.due-back`: each licence manager gets one message a day listing every material not yet returned that is due back within `productions.tasks.remind-before` (overdue ones included). 0 days turns it off, as for tasks.
- **Health check.** Two checks under Admin's health screen: royalty returns overdue, and hired materials overdue for return, each naming the production and date and linking to Licences.
- **Tests.** `layers/productions/tests/integration/reminders.test.ts`.

## Preset roles (part 6)

- `production-lead` holds `team.manage`, `task.manage`, `licence.manage` and `report.view` (and what they imply); `casting.offer` joins it when casting is built. Part 6 means it to be granted on one production.
- `committee-member` holds `team.view`, `task.view`, `licence.view` and `report.view` across the site.
- As with `technical-manager`, the key is shared with other modules' presets (Spaces' and Festival's `committee-member`): the first module switched on makes the role, and a role of that key that already exists is kept as it is, so a later module's abilities are not added to it; an administrator adds them under Admin.
- **Tests.** `layers/productions/tests/integration/presets.test.ts`.

## Tasks closing from Rehearsals (PD-18)

- The listener `follow-calls` closes tasks carrying `call:<kind slug>` when Rehearsals announces `rehearsals.call.published` for the production, with the call as the rule's source.
- `rehearsals.call.cancelled` now says `kindRemains`: whether another call of that kind for the production still stands (published or done), worked out by Rehearsals, which owns the calls. Only when none stands does the listener reopen what the rule closed. A task someone reopened by hand waits for the next published call.
- Rehearsals is a soft dependency (`uses`): with it off a `call:` task shows as not available and never closes.
- **Tests.** `layers/productions/tests/integration/tasks.test.ts` and Rehearsals' `gate.test.ts`.

## On a company's engagement (PD-35)

- Productions contributes `productions.work` to Companies' `companies.engagement-panel` (Companies is a
  soft dependency, `uses`). It applies when the engaged production has a task that is not "not needed"
  or a submitted show report, so an engagement with neither shows no panel.
- The panel lists the tasks in due order, with Done and Overdue badges, and each submitted show
  report's performance and summary. Companies has already checked the viewer (staff with
  `companies.engagement.view`, or the company's live contacts), so nothing here asks again; drafts and
  notes stay on the production's own pages.
- **Tests.** `layers/productions/tests/integration/engagement-panel.test.ts`.

## Under 18s (PD-46, R3-25), 1 December 2026

- **Who is under 18** comes only from core's `ageStatuses` (Identity's C-74), asked for today. Productions stores nothing about age.
- **Who sees it.** Only someone with `productions.team.manage` on the production, the same narrowing Rehearsals (W6) and Availability (A9) use. The team (`GET /api/productions/<id>/team`), the workspace and the contact sheet answer `underEighteen`, the account ids, and it is empty for anyone else. The screens show an "Under 18" chip beside those people; the contact sheet only beside people who share. It never reaches a credit, the public site or an export.
- **Late finishes.** Once core's `core.under-18.latest-finish` is set (it ships unset), the schedule gives leads `underEighteen` on each of the production's performances that ends after that time on its day, naming the team members under 18 that day, and S3 and S17 show "Late finish for under 18s". Calls and meetings on the schedule are left to Rehearsals (W7) and Availability (A9), which already warn for the people involved. A milestone carries a date and no time, so there is no finish to compare. Nothing is ever refused.
- **Tests.** `layers/productions/tests/integration/under-18.test.ts`.

## UI/UX pass 3 (PD-47 to PD-51, 6 December 2026)

- **Duplicate titles (PD-47).** `GET /api/productions/<id>/tasks` gives each template `duplicates`: its items' titles that the production already has as tasks made from another template, matched without regard to case. `POST .../tasks/apply` takes `skipDuplicates`; left out, every item not yet made from the template is made, as before.
- **Overdue card (PD-48).** `GET /api/productions/overdue` answers the three productions with the most overdue tasks that the reader may see the tasks of; the card's count is unchanged. The Tasks tab (console and workspace) starts on the due filter that `?due=overdue|week|undated` names, among all open tasks.
- **Act count (PD-49).** No new column: the show report view gives `acts`, the act count of the production's earliest submitted report that was not stopped, other than this performance's own; `next` carries `curtain: true` on the last act's down. Live mode and the console's report tab label it "Curtain down"; after it, a ghost button still offers another act, in case the show has changed.
- **Rights from the proposal (PD-50).** Productions now `uses` Programme planning and listens to `programme-planning.entry.accepted`. With `rightsStatus: 'none-needed'`, it makes the default template's `licence:secured` items (in the seeded template, "Apply for the rights" and the "Rights secured" milestone) on the new production as `not-needed`, reason "new writing, per the proposal", with the entry's id in `rule_source_id`. The default template's first-performance apply ignores tasks so marked, and any task made from one of the default template's rights items, when it asks whether the production has tasks yet, and skips those items as already made. The task does not exist before then, which is why it is made at acceptance rather than ticked. Reopening one clears the marker like any reopening, and the template still applies on the first performance (9 December 2026). The rights tasks are written as one guarded statement, so acceptance heard twice adds nothing more.
- **A licence from the proposal (rule 87, PD-21).** The same listener now makes one licence on the new production, titled after it, kind performance: `needed` makes it to-apply, `none-needed` makes it not-needed with the reason "An original work" (so `licence:secured` holds too, beside PD-50's tasks), and `held-by-company` makes it held-by-company on a visiting or hire production. Held-by-company on an own production or an event makes nothing, as Add would refuse it, and `unknown` makes nothing; an own production then shows the needed readiness line "Rights not secured". A production that already has a licence gets none, and the insert is guarded on its statement, so acceptance heard twice in one batch makes one (week review ruling 8 on PROD-W1, Matt, 10 December 2026).
- **Finished runs (PD-51).** `GET /api/productions/mine` reads each production's first start and last end from its scheduled and completed performances (core's stored dates can be empty for a run recorded after the fact) and adds `over` once the last performance has ended. Productions still current for the team (core's standing window) are listed; the over ones sort latest first.
- **Tests.** `tasks.test.ts` ("UI/UX pass 3"), `show-reports.test.ts` (acts), `workspace.test.ts` (finished runs); unit `show-report-acts.test.ts` and `app-composables.test.ts` (the due filter from the address).

## Not built yet

- Nothing from the first release is waiting.

## Review corrections (1 December 2026)

- **`reports:all-submitted` ignores drafts.** A draft performance left on a production after its run
  (a date added and never scheduled) has no report, so the milestone never closed. Part 3 counts
  completed performances only; drafts are now left out, as cancelled ones were.
- **Audited.** Withdrawing a single fee line from its row menu, and sending a show report round,
  each write an audit row; before, only withdrawing the whole licence did.
- **Row menus on the Rights tab.** Marking a fee settled or not settled, and marking materials
  returned, offer Undo on the toast. Withdrawing a fee and removing materials ask first, naming
  the line, since neither can be brought back.
