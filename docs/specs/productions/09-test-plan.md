# 8. Test plan

Fifty-two named cases (18 team, 14 tasks, 14 rights, 6 show reports; four added for Matt's answers of 24 November) that must never regress, written as failing tests before the code (spec, then tests, then implementation). Kinds follow the repository: unit, integration (Workers runtime with D1), e2e (Playwright), and conformance (the kit's build checks). They run on CI.

## Team and facts

| Test | Kind | Setup and action | Expected |
| --- | --- | --- | --- |
| Two positions, one person | integration | Add the same account as Director and Cast member | Two rows; `listTeam` lists both; one fact answer |
| Same position twice | integration | Add the same account to the same position while current | Refused, `productions.already-on-team` |
| Character required | integration | Add to Cast member with no character | Refused inline, naming the field |
| Hidden credit by default | integration | Add with "Credit as" unticked | A core credit exists with visibility hidden; `core.production-team` holds |
| Public credit when ticked | integration | Add with it ticked | The credit has core's default visibility, the position's role words and section |
| Credit in the same unit | integration | Make core's `addCredit` fail inside the add | Neither the team row nor the credit exists |
| Lost credit re-created | integration | Remove a current member's credit in core; run the daily job | A hidden credit exists and `credit_id` points at it |
| Leaving ends the facts | unit | Member with `left_on` yesterday | `team-member`, `team-lead`, `stage-management` do not hold |
| Standing period | unit | Last performance ended longer ago than core's setting | No fact holds although `left_on` is null |
| No performances yet | unit | A production with no performances | The facts hold for current members |
| Lead only from lead positions | unit | Member as Lighting designer only | `team-member` holds; `team-lead` does not |
| Stage management by department | unit | Member as Deputy stage manager | `stage-management` holds |
| Merged person appears once | integration | Merge two accounts both on the team in the same position | `listTeam` shows one row for the survivor |
| Contact only when shared | integration | Two members, one sharing | The sheet shows email and phone for one, neither for the other; neither shows with the setting off |
| Only I change my sharing | integration | A lead tries to switch another member's sharing | Refused |
| Events carry ids only | conformance | Announce team-member.added and .left | Payloads hold ids only; the kit's payload check passes |
| Untrained warns, never refuses | integration | Position requires training:lighting-desk; Training answers not-met at the first performance; add the person | Team row saved; the form warned with Training's routes; the row shows Training needed; a later training.record.awarded clears the flag on re-check |
| Training off flags nothing | integration | Training switched off; add someone to a position with requirements | No warning and no flag (whenUnavailable 'met'); the position's refs show as not checked |

## Tasks

| Test | Kind | Setup and action | Expected |
| --- | --- | --- | --- |
| Template applies once | integration | Apply the same production template twice | Each item made once |
| Anchored dates | unit | First performance on a Thursday; item at -14 days | Due on the Thursday two weeks before, theatre-local |
| Show night boundary | unit | First performance at 00:30 on Saturday | Anchored to Friday's operating day |
| Redate on move | integration | Move the first performance a week later | Every open unpinned task moves a week; pinned and done tasks do not |
| Redate is set-wise | integration | A production with 300 tasks; move a performance | One statement scoped by subquery; no bound list of ids |
| Not your task | integration | A member ticks a task owned by another position | Refused by the service |
| Two ticks, one record | integration | Two owners mark the same task done at once | One `done_by`; the other told it is already done |
| Not needed needs a reason | integration | Mark not needed with no reason | Refused inline |
| Rule closes, rule reopens | integration | `call:technical`: publish a call, then cancel it | Closed by rule, then open again |
| Second call keeps it closed | integration | Two technical calls; cancel one | Stays closed |
| Hand reopening wins | integration | Reopen a rule-closed task by hand; the same event arrives again for an unrelated call | Stays open until a new qualifying event |
| Document lapse reopens | integration | `document:productions.risk-assessment` signed off, then lapsed | Closed, then open |
| Absent module | integration | Rehearsals off; template item with `call:dress` | Saved; shown as not available; never closes |
| Reminder once a day | integration | Owner with five tasks due | One notification listing five |

## Rights

| Test | Kind | Setup and action | Expected |
| --- | --- | --- | --- |
| Grant needs a date and terms | integration | Grant a royalty licence without `royalty_bp` | Refused by the check |
| Held by company only for visiting | integration | Set held-by-company on an own production | Refused |
| Entry makes a licence | integration | Hear an accepted entry with `rightsStatus` needed, none-needed, held-by-company on visiting and on own, then unknown | One to-apply licence titled after the production; one not-needed; one held-by-company; none; then none and the needed line "Rights not secured" |
| Terms warn, never refuse | integration | Licence for five performances; schedule a sixth | Scheduled; warning and readiness line shown |
| Publish guard, warn | integration | Setting warn; publish an own production with an applied licence | Published; needed line "Rights not secured" |
| Publish guard, refuse | integration | Setting refuse; same | Refused, naming the licence |
| Visiting never stopped | integration | Setting refuse; publish a visiting production with no licence | Published |
| Royalty per performance | unit | 10% with a £50 minimum; figures £300 and £800 | £50 plus £80, total £130 |
| Rounding per line | unit | 7.5% of 1,001p | 75p for the line, half up |
| Figure unavailable | integration | Box office off; mark the return sent | Refused until every figure is typed; snapshot marks them typed |
| Fee events | integration | Change a fee's amount, then withdraw it | `fee-due` again with the same fee id, then `fee-withdrawn` |
| Return fixes the numbers | integration | Mark sent, then change a performance's sales | Snapshot unchanged |
| Billing line follows the licence | integration | Licence with billing wording: applied, then granted, then withdrawn; read core.production.public-lines each time | No line, then one line with placement credits, then none; the description is never changed |
| Public lines carry public data only | conformance | Run the kit's data-class check on the contribution | Only billing_wording (public) is read; no internal column such as billing_note or restrictions reaches the line |

## Show reports

| Test | Kind | Setup and action | Expected |
| --- | --- | --- | --- |
| One per performance | integration | Two stage managers open the report at once | One report |
| Prefill and typed wins | integration | Front of house records curtain up; the SM types a time; front of house corrects | The typed time stays |
| Submit needs the act times | integration | Submit with no last act down and no show stop | Refused inline, naming what is missing |
| Fixed after submit | integration | Try to change a timing, the summary and a note after submit | Each refused; an addendum is accepted |
| Actions become tasks | integration | Submit with two action notes | Two tasks with the notes' departments, due on the next performance's day |
| Offline replay | e2e | Live screen offline: three timings and a note, then reconnect | All four written once, in order |
