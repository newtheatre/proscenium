# 3. States and rules

Four records have a life cycle: a team member, a task, a licence and a show report. Every change below is one `db.batch`; claims that two people could make at once (submitting a report, closing a task) are conditional writes with the state in the statement's predicate.

## Team members

A team member is current from `joined_on` until `left_on`. There is no other state.

| Change | Who | Rule |
| --- | --- | --- |
| Add | `productions.team.manage` | The person must have an account; someone without one is invited through Identity's invitation and added on claiming. A per-character position needs `character_name`. The same person may hold two positions |
| Credit them | Same, in the same batch | Every current team member has a core credit, so core's fact `core.production-team` (which Spaces' booking rules read) holds for the whole team. The form offers "Credit as Director", ticked when `productions.team.offer-credits` is on: ticked writes the credit with core's default visibility, unticked writes it hidden. Productions calls core's `addCredit` in its own unit and stores `credit_id`. A daily job re-creates a hidden credit for a current member whose credit was removed in core |
| Check training | Automatic, on add, on a change of position, on a change to the position's requirements, and on Training's record events | When the position carries requirement refs, Productions calls requirements.check for the member at the later of today and the first performance (or the person's first rehearsal call, when Rehearsals is on), with whenUnavailable 'met' so nothing is flagged while Training is off. Not met warns the person adding them in the form, quoting requirements.describe and Training's routes, and marks the row "Training needed" for the leads; it never refuses. Warning rather than Matt's 16 November refuse-with-override default is a deliberate choice for positions, by his ruling of 24 November. Training's awarded, lapsed, cut-short and revoked events only trigger a fresh check |
| Change position or character | Same | Offers "Update the credit too", ticked; `updateCredit` in the same unit |
| Leave | Same, or the person themselves | Sets `left_on` (today by default). Keeps the credit unless "Remove the credit" is ticked (someone who dropped out before the run) |
| Remove the last lead | Same | Allowed, with a warning that nobody will hold `productions.team-lead`. Never refused: a theatre can still manage through the preset role |
| Share contact details | The person only | Their own switch, per production, in My productions. Nobody else sees or changes it |
| Offer credited people | Automatic | When a production has credits linked to accounts that hold no team position (an accepted entry's proposed team, a credit added in core), the People tab (UI-47) says "3 people are credited but not on the team" and offers "Add to the team" in each one's row (the workspace's team shows Add beside each), the position matched by the credit's role words. Nothing is added silently |

_Diagram in the [planning doc](https://claude.ai/artifact/TaJ813JJiX2RWRyUKn64iF): joining and leaving a team, the credit at each step._

_Diagram in the [planning doc](https://claude.ai/artifact/TaJ813JJiX2RWRyUKn64iF): training check on a position, warns, never refuses._

A position with requirement refs is checked whenever the member, the position or Training's records change; an unmet requirement warns and flags, and the team member is saved either way.

**The three facts** (declared in part 6) are worked out from stored dates, so two screens cannot disagree:

- `productions.team-member` holds on a production for an account with a team row whose `joined_on` has come and whose `left_on`, if set, has not passed, until core's `core.programme.team-standing-after` has passed since the production's last performance ended. A production with no performances counts as current, as core's own fact does.
- `productions.team-lead` holds the same way, counting only positions marked lead.
- `productions.stage-management` holds the same way, counting only positions in the stage-management department.

## Tasks and milestones

_Diagram in the [planning doc](https://claude.ai/artifact/TaJ813JJiX2RWRyUKn64iF): task life cycle, 3 states._

| Change | Who | Rule |
| --- | --- | --- |
| Apply a production template | `productions.task.manage`; automatically for the kind's default template when a production is created or an entry accepted | Makes one task per item not already made from it (`template_item_id`), so applying twice adds nothing |
| Date | Automatic | `due_on` is the anchor's operating day plus `offset_days`. First and last performance count scheduled performances only. No performances yet: the task shows "Dated when performances are scheduled" |
| Redate | Automatic, on `core.performance.scheduled`, `.rescheduled`, `.moved` and `.cancelled` | Recomputes every open, unpinned task of the production in one statement, scoped by subquery on the production. A typed date sets `due_pinned` and is never moved |
| Mark done | The owner (by position or by name) with `productions.task.work`; anyone with `productions.task.manage` | Conditional on state open. Records who and when |
| Not needed | Same | Needs a reason. Shown struck through, counted as closed |
| Reopen | `productions.task.manage` | Clears `done_at`, `done_by`, `closed_by_rule` |
| Close by rule | Automatic | See "Closes when" below. Only an open task closes; a task someone reopened by hand waits for the next event |
| Reopen by rule | Automatic | Only a task the same rule closed (`closed_by_rule`), and only when the rule stops holding (a cancelled call with no other published call of its kind, a lapsed document) |
| Remind | Daily at 08:00 | Each owner gets one notification listing their tasks due within `productions.tasks.remind-before`. Leads get the digest set by `productions.tasks.digest` |

**Closes when.** A reference is one of the following. Each is checked when a template item is saved, and a reference whose module is off is shown as "Not available: Rehearsals is off" and never closes anything.

| Reference | Closes when | Heard from |
| --- | --- | --- |
| `licence:secured` | The production has at least one licence and every licence is granted, not needed or held by the company | Productions itself |
| `licence:return-sent` | Every royalty-bearing licence has its return marked sent | Productions itself |
| `team:<position id>` | Someone holds the position | Productions itself |
| `reports:all-submitted` | Every completed performance has a submitted show report | Productions itself |
| `core:published` | The production is published | `core.production.published` |
| `core:poster` | The production has a poster | `core.production.updated`, then core's media service |
| `box-office:on-sale` | Any performance of the production is on sale | `box-office.performance.opened` |
| `document:<kind>` | A signed-off (or, for a kind with no sign-off, filed) document of that kind is on the production; reopens on lapse | `governance.document.signed-off`, `.filed`, `.lapsed` |
| `call:<kind slug>` | A published rehearsal call of that kind exists for the production; reopens when the last one is cancelled | `rehearsals.call.published`, `.cancelled` |

_Diagram in the [planning doc](https://claude.ai/artifact/TaJ813JJiX2RWRyUKn64iF): closes when, closing and reopening by rule._

The default "Main house play" production template, as a starting point a theatre edits:

| Item | Kind | Due | Owner | Closes when |
| --- | --- | --- | --- | --- |
| Apply for the rights | task | 120 days before first performance | Producer | `licence:secured` |
| Rights secured | milestone | 90 days before first performance |  | `licence:secured` |
| Team confirmed: stage manager | milestone | 60 days before first performance |  | `team:<Stage manager>` |
| Poster approved | milestone | 42 days before first performance | Producer | `core:poster` |
| Production published | milestone | 35 days before first performance |  | `core:published` |
| On sale | milestone | 35 days before first performance |  | `box-office:on-sale` |
| Risk assessment signed off | milestone | 14 days before first performance | Production manager | `document:productions.risk-assessment` |
| Technical rehearsal | milestone | 2 days before first performance |  | `call:technical` |
| Dress rehearsal | milestone | 1 day before first performance |  | `call:dress` |
| Get-out | milestone | the day of the last performance | Production manager |  |
| All show reports submitted | milestone | 2 days after last performance | Stage manager | `reports:all-submitted` |
| Royalty return sent | task | 14 days after last performance | Producer | `licence:return-sent` |

## Licences

_Diagram in the [planning doc](https://claude.ai/artifact/TaJ813JJiX2RWRyUKn64iF): licence life cycle, 7 states, 3 count as secured._

| Change | Who | Rule |
| --- | --- | --- |
| Add | `productions.licence.manage` | Starts at to-apply, or not-needed with a reason, or held-by-company (only on a production of kind visiting or hire). An accepted entry with `rightsStatus` needed makes one to-apply licence titled after the production; none-needed makes one not-needed, reason "An original work"; held-by-company makes one held-by-company on a visiting or hire production, and nothing on any other kind; unknown makes nothing and the readiness line asks. A production that has a licence already gets none (week review ruling 8, Matt, 10 December 2026) |
| Apply | Same | Needs `applied_on` |
| Grant | Same | Needs `decided_on`; the fee columns must match the basis |
| Refuse | Same | Needs `decided_on`. A refused licence may be applied for again (back to applied) |
| Withdraw | Same | From any state but not-needed. Every unsettled fee is withdrawn and announced |
| Check terms | Automatic, on grant and on every performance change | Warns, never refuses, when scheduled performances outnumber `performances_licensed`, fall outside the licensed dates, or a performance's capacity exceeds `capacity_limit`. The warning is a readiness line and a flag on the Rights tab |
| Publish without secured rights | Core's change guard | For a production of kind own, publishing while any licence is to-apply, applied or refused, or no licence exists: `productions.rights.publish-without-licence` decides. Warn (default) lets it through and leaves a needed readiness line; refuse stops it, saying which licence |
| Fees | Same as add | A flat or per-performance licence makes its fee lines when granted, dated by the person. A royalty licence makes one estimated royalty line due on `return_due_on`. Every create and change announces `productions.licence.fee-due` with the fee's id; a withdrawal announces `productions.licence.fee-withdrawn` |
| Estimate the royalty | Daily, while the production has performances | Reads the licence's figure through `readMeasure` and updates the estimated line; announced again only if the amount changed |
| Mark the return sent | `productions.licence.manage` | Fixes `return_snapshot` and makes the royalty line final. Needs every performance's figure: from `readMeasure`, or typed when Box office is off or the figure is unavailable |

_Diagram in the [planning doc](https://claude.ai/artifact/TaJ813JJiX2RWRyUKn64iF): publish guard, three questions, four outcomes._

**The royalty.** For each completed performance: per-performance basis, `flat_minor`; royalty, `figure × royalty_bp ÷ 10,000`; royalty-with-minimum, the larger of that and `minimum_minor`. Each performance is rounded half up to the minor unit, then summed, so the return can be checked line by line against the holder's own statement.

```latex
\text{royalty} = \sum_{p} \max\left( \operatorname{round}\left( \frac{F_p \cdot b}{10\,000} \right),\ m \right)
```

where F is the performance's figure in minor units, b the rate in basis points and m the minimum (0 when there is none).

**Billing wording.** Productions contributes to core's `core.production.public-lines` (C-75): for a production, one line per licence that is granted, not needed with wording, or held by the company, carrying its billing wording with placement `credits` in licence order. A licence that is withdrawn, refused or back to applied drops its line at the next read; nothing is copied, so a corrected wording shows at once. Core draws the lines on the public production page; Productions never writes the page or the description. The Rights tab previews the line as the public will see it.

## Show reports

_Diagram in the [planning doc](https://claude.ai/artifact/TaJ813JJiX2RWRyUKn64iF): show report, draft to sent round._

| Change | Who | Rule |
| --- | --- | --- |
| Start | `productions.report.write` on the performance (stage management by fact) | One per performance, made on first open or on the first Front of house timing heard. Not for a cancelled performance |
| Prefill timings | Automatic, on `front-of-house.timing.recorded` | curtain_up becomes act-up 1; interval_start act-down 1; interval_end act-up 2; curtain_down the last act's act-down. A correction updates a prefill only while its source is still front-of-house: a typed time always wins |
| Write | Same | Timings, a summary and notes by department, any number. A note marked "Action" becomes a task on submit |
| Correct a note before submit | The note's author | Adds a correction row; the screen shows only the latest. Notes are append-only throughout |
| Submit | `productions.report.submit` | Conditional on draft. Needs act-up 1 and the last act's act-down, or a show-stop. Fixes the snapshot (house count from `readMeasure`, or typed; each act's running time, less holds; each interval). Makes a task per action note: the note's department, no owner, due on the next performance's operating day, or the next day after the last |
| Distribute | Automatic when `productions.reports.auto-distribute` is on, else by hand | Notification `productions.show-report.submitted` to everyone holding `productions.report.view` on the performance, each department's notes first for that department's members. Sets `distributed_at` |
| Add an addendum | `productions.report.write` | After submit only; never changes what was submitted |
| Chase | Daily at 10:00 | A report still draft, or never started, `productions.reports.due-after` past the performance's end: the writer, then the production's stage management, are told |

**About the show, not a person.** The note form says so and links to Front of house's "Report an incident" when that module is on. No show report field holds a name, a health detail or a welfare note, and none travels in an event.
