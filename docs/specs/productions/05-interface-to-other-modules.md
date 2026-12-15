# 4. Interface to other modules

Productions calls only core's services. Everything it shows from another module arrives through a point that module contributes to, or an event it announces, so every link below except `core` is a `uses` and the module works alone.

## Manifest

| Field | Value |
| --- | --- |
| `id` | `productions` (to be added to the reserved module ids, with the other third-round modules, by Integration) |
| `requires` | `core` |
| `uses` | `governance`, `rehearsals`, `front-of-house`, `box-office`, `programme-planning`, `companies`, `reports`, `forms` (later slice only) |
| Required by | `rehearsals` (agreed 23 November) |
| Table prefix | `productions_` |
| Address prefixes | none new: console pages join core's Programme group under `/console/programme/...` sit inside core's console shell; the members' page is `/members/productions` |

## Services exported

For modules that list `productions` under `requires`. Each is a pure read or a unit-of-work write; none checks an ability (the caller's route checks its own).

| Service | Answers | Used by |
| --- | --- | --- |
| `listTeam(productionId, { includeLeft = false })` | `{ teamMemberId, accountId, name, positionId, positionName, departmentTermId, departmentSlug, lead }[]`, ordered by department, position sort, name; read through the kit's account scope | Rehearsals: who may be called |
| `teamPositionsOf(accountId)` | `{ productionId, positionId, lead, departmentSlug }[]` current only | Rehearsals: My calls |
| `DEPARTMENT_VOCABULARY` | the constant `'core.department'` | Rehearsals' report notes |

## Facts declared

| Fact | Record type | Standing | Holds when |
| --- | --- | --- | --- |
| `productions.team-member` | `core.production` | yes | Part 3: a current team row, until core's team standing period after the last performance |
| `productions.team-lead` | `core.production` | yes | The same, counting lead positions only |
| `productions.stage-management` | `core.production` | yes | The same, counting stage-management positions only. A grant or fact on a production reaches its performances, so this covers the show report |

Rehearsals maps `rehearsals.schedule.manage` to `productions.team-lead` and its schedule view to `productions.team-member`. Companies' fact `companies.contact-of` is suggested as a holder of `productions.task.view` and `productions.report.view` on its production (part 6).

## Points declared

| Point | Kind | Contract | Contributors |
| --- | --- | --- | --- |
| `productions.schedule-entry` | code | `id`, `label`, `ability`, `read(productionId, from, to)` answering `{ at, endsAt?, title, kind, to? }[]`, theatre-local dates, a source with nothing answers [] | Rehearsals: published calls (agreed). Inventory: loans due back (agreed). Availability: arranged meetings carrying the context productions.production (kind meeting, agreed). Productions itself: milestones, performances (from core), materials due back |
| `productions.workspace-tab` | data | core.record-tab's shape: `id`, `ability`, `component`, `order`, `count?`; the component receives `productionId`. Drawn on the members' production workspace after Productions' own tabs, because core.record-tab draws on the console record page | Rehearsals: Rehearsals tab (agreed). Availability: an Availability item linking to the member's own availability and any open request for the production (agreed). Budgets and Inventory may add theirs |

## Contributions to other modules' points

| Point | Contribution |
| --- | --- |
| `core.record-tab` on `core.production` | Team (`productions.team.view`), Tasks (`productions.task.view`), Rights (`productions.licence.view`), Schedule (`productions.task.view`), Show reports (`productions.report.view`) |
| `core.record-tab` on `core.performance` | Show report |
| `core.record-fact` on `core.production` | "Rights: granted" (or the worst state), "Tasks: 3 overdue", "Next milestone: Poster approved, 4 March" |
| `core.record-check` on `core.production` | "Rights secured" (needed when `productions.rights.publish-without-licence` is refuse), "Licence terms fit the performances", "A stage manager is on the team", "Show reports submitted" (after the last performance) |
| `core.list-column` on the productions list | Rights (state chip), Tasks overdue (number), Next milestone (date) |
| `core.change-guard` | Publishing a production of kind own without secured rights, when the setting is refuse (part 3) |
| `core.navigation` | Entries in core's Programme group (gated on the page's ability): Licences, Show reports, Production templates, Positions, Rights holders. Members menu: My productions, which opens each production's members' workspace at /members/productions/<slug> (tabs Overview, Team, Tasks, Schedule, Show reports, and Rights for leads) |
| `core.upcoming` | My tasks due, materials I must return, performances where I write the show report |
| `core.home-card` | Console home: tasks overdue and show reports outstanding, for holders of the production abilities |
| `core.tonight-tile` | "Show report" for holders of `productions.report.write` on tonight's performance |
| `core.quick-action` | "Write tonight's show report" |
| `core.vocabulary` | `core.department` is core's, not contributed here: a core amendment, ruled provisionally by Integration on 23 November so Budgets, Inventory, Rehearsals and Productions share one list. Productions asks only that it is seeded with the twelve terms in part 1's glossary |
| `core.record-resolver` | `productions.team-member`, `productions.task`, `productions.licence`, `productions.show-report`, `productions.template`, `productions.position` |
| `core.measure` | `productions.tasks-overdue` (level, by production), `productions.show-reports-submitted` and `productions.show-reports-late` (sum, by performance, production, season, collection, venue, space, day, month), `productions.licences` (level, by `productions.licence-state`), `productions.royalty-due` (money, sum, by performance and production), productions.licensed-figure (money, sum, by performance: each licence's chosen box office figure read through readMeasure, so the shipped report lists fixed figure ids) |
| `core.health-check` | Royalty returns overdue; hired materials overdue for return |
| `core.notification-type` | See below |
| `governance.document-kind` | `productions.risk-assessment` { attachesTo `core.production`, reviewEvery null, signOffAbility `productions.risk-assessment.sign-off`, separateSigner true, required true, createAbility productions.task.manage }; `productions.licence-agreement` { attachesTo `core.production`, no sign-off, required false, createAbility productions.licence.manage } |
| `reports.report` | `productions.licensing-return`: scope production, rows by performance, columns box-office.tickets-sold, productions.licensed-figure, productions.royalty-due, with totals; ability `productions.licence.view` |
| `companies.engagement-panel` | Tasks and show reports for the engaged production, for holders of `companies.contact-of` |
| `forms.slot` (later) | `productions.audition-questions` |
| `core.production.public-lines` (C-75) | One line per licence that is granted, not needed with wording, or held by the company and has billing wording: { text: billing_wording, placement: 'credits', order: licence order }. Public data only; read live, never copied. Matt's ruling of 24 November (first release) |
| `core.requirement` (host) | Productions hosts requirement refs on positions (record type productions.position), as Front of house does on duties (TR-23; routes TR-37). It asks requirements.check(accounts, refs, at, 'met') and words the warning with requirements.describe. First release, by Matt's ruling of 24 November |
| `core.practice-scenario` | One scenario and sample set per /live page, as Practice mode Q5 requires (the build refuses a /live page without one): "Write a show report" for /live/show-report, with a sample performance, prefilled front of house timings and two notes (first release, PD-30); "Call the show" for /live/show-call, shipped with it (later, PD-36) |

## Notifications

| Type | Lane | To | When |
| --- | --- | --- | --- |
| `productions.team.added` | prompt | The person | Added to a team: production, position, who to ask |
| `productions.task.reminder` | prompt | Each owner | Daily, tasks due within the reminder period, one message per person |
| `productions.task.digest` | bulk | Each team lead | Weekly or daily per setting: overdue and coming tasks and milestones |
| `productions.show-report.submitted` | prompt | Holders of `productions.report.view` | On distribution; each department's notes first for its own members |
| `productions.show-report.chase` | prompt | The writer, then stage management | Report outstanding past the due period |
| `productions.licence.return-due` | prompt | Holders of `productions.licence.manage` on the production | 3 days before and on `return_due_on` |
| `productions.materials.due-back` | prompt | The same | Before `due_back_on`, by the task reminder period |

## Events announced

Payloads hold ids and internal values only. Internal events never reach webhooks.

| Event | Payload | Internal |
| --- | --- | --- |
| `productions.team-member.added` | `teamMemberId`, `productionId`, `accountId`, `positionId` | yes |
| `productions.team-member.left` | the same | yes |
| `productions.task.closed` | `taskId`, `productionId`, `kind`, `byRule` | no |
| `productions.task.reopened` | `taskId`, `productionId` | no |
| `productions.licence.state-changed` | `licenceId`, `productionId`, `state` | no |
| `productions.licence.fee-due` | `feeId`, `licenceId`, `productionId`, `kind`, `amountMinor`, `currency`, `dueOn`, `estimated` | yes |
| `productions.licence.fee-withdrawn` | `feeId`, `licenceId`, `productionId` | yes |
| `productions.show-report.submitted` | `reportId`, `performanceId`, `productionId` | no |

## Events heard

| Event | From | Does |
| --- | --- | --- |
| `core.production.published`, `core.production.updated` | Core | Close `core:published`, `core:poster` |
| `core.performance.scheduled`, `.rescheduled`, `.moved`, `.cancelled` | Core | Redate open unpinned tasks; recheck licence terms; recompute `return_due_on` |
| `core.performance.completed` | Core | Start counting the show report as due |
| `box-office.performance.opened` | Box office | Close `box-office:on-sale` |
| `front-of-house.timing.recorded` | Front of house | Prefill show report timings |
| `rehearsals.call.published`, `.cancelled` | Rehearsals | Close or reopen `call:<kind>` |
| `governance.document.signed-off`, `.filed`, `.lapsed` | Governance | Close or reopen `document:<kind>` |
| `programme-planning.entry.accepted` | Programme planning | Make one licence from `rightsStatus` as part 3's Add says (rule 87, PD-21); with none-needed, also make the default template's rights items already not needed (PD-50). Built so far: those two; the default template applies on the first scheduled performance, and offering credited people is not built |
| `training.record.awarded`, `.lapsed`, `.cut-short`, `.revoked` | Training | Re-run the training check for that account's current team rows on positions with requirements; the event is never the answer |

## Jobs

| Job | When | Lane | Does |
| --- | --- | --- | --- |
| `productions.remind-tasks` | daily 08:00 | prompt | Task reminders |
| `productions.send-digest` | daily 08:00, sends on the setting's day | bulk | Leads' digest |
| `productions.estimate-royalties` | daily 04:30 | bulk | Updates estimated royalty lines through `readMeasure`, after the show night rolls over |
| `productions.chase-reports` | daily 10:00 | bulk | Chases outstanding show reports |
| `productions.remind-returns` | daily 09:00 | prompt | Returns and materials due |

## Record types

| Record type | Table | Parent | Owner |
| --- | --- | --- | --- |
| `productions.team-member` | team_members | `core.production` | `account_id` |
| `productions.task` | tasks | `core.production` | `owner_account_id` |
| `productions.licence` | licences | `core.production` |  |
| `productions.show-report` | show_reports | `core.performance` |  |
| `productions.template` | templates | none |  |
| `productions.position` | positions | none |  |

## Agreed with other third-round threads (23 November 2026)

| Thread | Agreed |
| --- | --- |
| Rehearsals | Requires Productions; `listTeam`; vocabulary `core.department` for rehearsal report notes too; contributes calls to `productions.schedule-entry`; call kinds rehearsal, read-through, music, movement, fight, fitting, technical, dress, photocall; hears `productions.team-member.left` |
| Governance | Kinds declared here, Documents tab and readiness lines drawn by Governance; no service calls; events signed-off, filed, lapsed |
| Budgets and claims | No budget here; Budgets hears `fee-due` and keys a commitment on `feeId` under its category `rights`; contributes the Budget tab and fact |
| Companies | Rights holders stay here; "held by company" matches the agreement's clause; `companies.contact-of` may hold task and report views; panel on `companies.engagement-panel` |
| Programme planning | `programme-planning.entry.accepted` with `rightsStatus` (none-needed, needed, held-by-company, unknown); proposed team arrives as core credits |
| Reports | Figures through core's `readMeasure`; Productions owns the royalty and contributes `productions.licensing-return`; the figure each licence uses is named on the licence |
| Inventory | Loans and pull lists are Inventory's; it contributes to the schedule; show report notes link to its fault form |
| Festival-ready changes | Core credit services (C-68); `front-of-house.timing.recorded` (FH-53); the backstage board moves here as the later show call (Matt, 24 November). Availability (also agreed): Productions contributes groups to availability.group, ids productions.team:<production>, productions.department:<production>:<core.department slug> and productions.position:<production>:<position>; members() is the current team from listTeam; canPlan holds for productions.team-lead or productions.team.manage on that production; Productions owns no meeting record, so production meetings are Availability's arranged meetings |
| Training (amended), 24 November | Requirement refs stored on positions (TR-23, TR-37); answer from requirements.check with whenUnavailable 'met', checked at the later of today and the first performance or first call; record events only prompt a re-check; warning is a deliberate choice for positions |
| Integration, 24 November | Core point core.production.public-lines, story C-75 in spec 15's series, read(productionId) returning { text, placement, order }[], public data only, separate from C-69's sections; R3-05 answered |
