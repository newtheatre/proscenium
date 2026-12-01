# 12. As built

Where the build departs from, or is narrower than, parts 1 to 11. The build is the reference from here on. This note lists the names the specification uses that the build does not have. The text above is left as written where the thing is still to come.

## Names the build does not have (1 December 2026)

Renamed in the text above: the job `membership.build-export` is `membership.export-members`.

- **`membership.verifier`.** Not a point. Membership ships three fixed verifiers, `membership.staff`, `membership.email-domain` and `membership.list`, and a scheme's `verifier` column names one of them, with its settings in `verifier_config`. No other module can contribute one. Parts 1 to 4 and the foundations index say "point" and "contribution"; read them as "one of the three".
- **Forms contributions.** `membership.start-membership` (a `forms.outcome-action`) and `membership.simple-application` (a `forms.template`) were not built, and `forms.bindable` does not exist for Membership to leave unused. Membership contributes the `forms.slot`s `membership.application` and `membership.member-fields`, and listens to `forms.response.decided` (listener `application-decided`): approving the application at the form's decision stage is what starts the membership.
- **Notification types.** Built: `membership.welcome`, `membership.pay-link`, `membership.renewal-open`, `membership.renewal-final`, `membership.lapsed` and `membership.export-ready`. Not built: `membership.action-needed`, `membership.declined`, `membership.ended` and the staff type `membership.application-waiting`. An applicant hears of a decision through Forms' response-status notice; staff see waiting applications as the count `membership.applications-waiting` and a health check of the same name.
- **Events.** Built: `membership.scheme.opened`, `membership.scheme.closed` and `membership.membership.started`. Not built: `membership.membership.applied`, `membership.membership.declined`, `membership.membership.expired` and `membership.membership.lapsed`.
- **Jobs and tasks.** `membership.announce-lapses` was not built: `membership.send-reminders` (daily at 09:00) sends the renewal and lapsed notices, and nothing is announced. `membership.load-list` was not built as a job: a list file is read, hashed and loaded inside the import request, and the file is never stored.
- **Identity's side.** `core.account-email.removed` was not built (only `core.account-email.verified` is announced), so a removed address is not rechecked against a list.
- **Fees.** `membership-fees.refunds.cooling-off` was not built, so a join page makes no promise of a full refund. The refund setting the build declares is `membership-fees.refunds.end-on-full-refund`.

## Review fixes (lane C review), 1 December 2026

- **Schemes list.** Archived schemes sit below a closed `CollapsibleDivider` ("Archived schemes"), so the list shows what is current. Tested in `tests/e2e/membership-scheme.spec.ts`.
- **Fees** on the join form and the join page are written with `useMoneyText()`, in the theatre's language and with the currency's own decimal places.
- **Applications waiting** show the day applied in the theatre's time zone (it was the UTC date, a day early just after midnight in summer).
- **J4 holds under a race.** Joining read whether the person already held the scheme and then wrote the active membership, so two joins at once made two. The active insert now carries the same test on the statement (an active membership of the scheme, for any of the person's merged accounts, current on the start day) and refuses the loser with `membership.join.already-held`. Only joining asks for this: a renewal starts while the old term is still in its grace days, and staff may add a membership with dates of their choosing.
