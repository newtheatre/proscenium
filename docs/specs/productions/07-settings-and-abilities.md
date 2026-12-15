# 6. Settings and abilities

Eleven settings (one for the later slice) and seventeen abilities (three for later slices), in Foundations' formats. Productions adds no preset role; it maps onto Identity's existing keys and its own three facts.

## Settings

One home: Admin > Modules > Productions, one section per group (team, tasks, rights, reports, retention), reached from the console pages through the cog modal scoped to the page. All are changed by holders of `productions.settings.manage`, have audience staff and are not quotable, so those columns are given once here. Durations use the kit's DurationInput and are stored as seconds. Every default is a proposal for the workshops, as the repository's rule on provisional configuration requires.

| Key | Kind | Default | Limits | Purpose |
| --- | --- | --- | --- | --- |
| `productions.team.offer-credits` | boolean | true |  | Whether "Credit as ..." starts ticked when adding a team member |
| `productions.team.contact-sheet` | boolean | true |  | Whether the team sees a contact sheet at all. Off hides every shared email and phone. The under 18 late-finish warning (R3-25) reads core's core.under-18.latest-finish, not a key of this module |
| `productions.tasks.remind-before` | duration | 3 days | 0 to 30 days; 0 turns reminders off | When owners are first reminded of a task |
| `productions.tasks.digest` | choice | weekly | off, daily, weekly | How often leads get the digest of overdue and coming tasks |
| `productions.tasks.digest-day` | choice | monday | monday to sunday | The weekly digest's day; shown only when weekly |
| `productions.rights.publish-without-licence` | choice | warn | warn, refuse | Whether core refuses to publish an own production without secured rights |
| `productions.rights.return-due-after` | duration | 14 days | 0 to 90 days | After the last performance, when a royalty return is due by default |
| `productions.reports.due-after` | duration | 12 hours | 1 hour to 7 days | After a performance ends, when an outstanding show report is chased |
| `productions.reports.auto-distribute` | boolean | true |  | Send each submitted show report to everyone who may read it |
| `productions.reports.visible-to-team` | choice | all-team | all-team, leads-and-stage-management | Whether the whole team reads show reports or only leads and stage management. A service guard; the ability mapping is unchanged |
| `productions.retention.auditions` | duration | 1 year | 3 months to 3 years | Later slice. After the production's last performance, when audition sign-ups and panel notes are erased |

## Abilities

| Ability | Acts on | Risk | Owner | Implies | Purpose | Suggested holders |
| --- | --- | --- | --- | --- | --- | --- |
| `productions.team.view` | `core.production` | normal | ignored |  | See the team and the contact sheet | Fact `productions.team-member`; `production-lead`; `committee-member` |
| `productions.team.manage` | `core.production` | normal | ignored | team.view, core.account.find | Add, change and remove team members and their credits | Fact `productions.team-lead`; `production-lead` |
| `productions.position.manage` | site | normal | ignored |  | Edit positions and the department vocabulary | `technical-manager`; `administrator` |
| `productions.task.view` | `core.production` | normal | ignored |  | See tasks, milestones and the schedule | Fact `productions.team-member`; fact `companies.contact-of`; `committee-member` |
| `productions.task.work` | `core.production` | normal | grants | task.view | Mark one's own tasks (by name or by position) done or not needed. The service limits it to one's own | Fact `productions.team-member` |
| `productions.task.manage` | `core.production` | normal | ignored | task.view, task.work | Create, edit, assign, reopen; apply a production template | Fact `productions.team-lead`; `production-lead` |
| `productions.template.manage` | site | normal | ignored |  | Edit production templates | `technical-manager`; `administrator` |
| `productions.licence.view` | `core.production` | normal | ignored |  | See licences, terms, fees, materials and returns | Fact `productions.team-lead`; `production-lead`; `finance-officer`; `committee-member` |
| `productions.licence.manage` | `core.production` | normal | ignored | licence.view | Record and change licences, rights holders, fees, materials; mark a return sent | `production-lead` |
| `productions.report.view` | `core.performance` | normal | ignored |  | Read show reports | Fact `productions.team-member` (subject to the visibility setting); fact `companies.contact-of`; `front-of-house-manager`; `technical-manager`; `committee-member` |
| `productions.report.write` | `core.performance` | normal | ignored | report.view | Start a show report, record timings and notes, add addenda | Fact `productions.stage-management` |
| `productions.report.submit` | `core.performance` | normal | ignored | report.write | Submit and send round a show report | Fact `productions.stage-management` |
| `productions.risk-assessment.sign-off` | `core.production` | privileged | ignored |  | Sign off a risk assessment (Governance's sign-off for this kind) | `technical-manager` |
| `productions.settings.manage` | site | privileged | ignored |  | Change the settings above | `administrator` |
| `productions.show-call.run` | `core.performance` | normal | ignored | report.write | Later. Run the show call | Fact `productions.stage-management` |
| `productions.audition.manage` | `core.production` | normal | ignored |  | Later. Run auditions; read and write panel notes. `audit: 'read'` | Fact `productions.team-lead` |
| `productions.casting.offer` | `core.production` | normal | ignored | audition.manage | Later. Make and withdraw casting offers | Fact `productions.team-lead`; `production-lead` |

Notes:

- **No refusals are declared.** "Only your own tasks", "only the note's author corrects it" and "the visibility setting" are guards in the service, as Foundations requires.
- **`team.manage` implies `core.account.find`**, so whoever builds a team can search people by name in that list and nobody else gains a search.
- **The risk assessment sign-off is privileged** (strong, fresh), because it is a safety decision. A theatre may map it to a fact of its own choosing; mapping a privileged ability to a fact asks for confirmation.
- **Licence money is not finance access.** `licence.manage` shows agreed terms only; budgets and payments stay behind Budgets' and Finance's abilities.

## Facts

| Fact | Record type | Standing | Holds when |
| --- | --- | --- | --- |
| `productions.team-member` | `core.production` | yes | A current team position, until core's `core.programme.team-standing-after` after the last performance |
| `productions.team-lead` | `core.production` | yes | The same, lead positions only |
| `productions.stage-management` | `core.production` | yes | The same, stage-management positions only |

Unlike core's `core.production-team`, these facts grant by default (through the suggested holders above), because a team position is a working assignment someone made on purpose, not a public credit.

## Preset roles this module maps onto

| Preset key | Scope | Abilities from this module |
| --- | --- | --- |
| `production-lead` | one production | team.manage, task.manage, licence.manage, report.view, casting.offer (later) |
| `technical-manager` | site | position.manage, template.manage, risk-assessment.sign-off, report.view |
| `committee-member` | site | team.view, task.view, licence.view, report.view |
| `front-of-house-manager` | site | report.view |
| `finance-officer` | site | licence.view |
| `administrator` | site | position.manage, template.manage, settings.manage |
| `visiting-company` | one production | task.view, report.view |
