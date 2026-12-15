# 12. As built

Where the build departs from, or is narrower than, parts 1 to 11. The build is the reference from here on. This note says which stories the build carries, where it behaves differently from the text, and which names the specification uses that the build does not have. The text above is left as written where the thing is still to come. The modules are `layers/membership` and `layers/membership-fees`.

## The stories, as built (1 December 2026)

Every first-release story is built, in both modules, with integration tests in each module's `tests/integration`: schemes and length options (MEM-01 to MEM-04, MEM-56), the standing and its facts (MEM-06 to MEM-09), joining, applications and the application form (MEM-10 to MEM-14, MEM-16, MEM-17), the three verifiers and lists (MEM-18 to MEM-21, MEM-23, MEM-57), staff work and import (MEM-24 to MEM-28, MEM-49), renewal and ending (MEM-29 to MEM-32), a member's own view, custom fields and the card (MEM-33, MEM-34, MEM-51), the requirement source (MEM-35, MEM-58), fees (MEM-36 to MEM-42, MEM-53), merging, erasure, setup and switching off (MEM-43 to MEM-46), and the figures for Reports (MEM-50).

The later stories are not built: MEM-05 (one scheme's grant), MEM-15 (`membership.start-membership`), MEM-22 (a theatre's own verifier), MEM-47 (renewing from a stored card), MEM-48 (shared memberships), MEM-52 (cooling-off refunds), MEM-54 (capacity and a waiting list) and MEM-55 (an audience source for Communications).

### Where this differs

- **Withdrawing takes the form response with it (J6, MEM-14)** through Forms' `withdrawSlotResponse`, in the same unit, rather than the `withdrawResponses` part 4 names. The response leaves the approver's queue and keeps its answers and a history row.
- **Renewing in grace starts today (R1, R2).** `renewalStarts` begins a renewal the day after the old membership ends when it is made on or before that day, and today when it is made during the grace days. After the grace, renewing is refused with `membership.renew.too-late`; the person joins again instead (MEM-31), keeping their member number (A3) and, since "member since" is read as their earliest start date, an unbroken "member since".
- **The members list is audited through its ability.** `membership.membership.view` is declared `audit: 'read'`, so the kit writes the read entry for every route that needs it, the members list among them, rather than each route writing its own (MEM-26).
- **The export runs as the job `membership.export-members`** (MEM-27), delivered through the file slot `membership.members-export`.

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
- **Erasure discards members exports** (rule X4, ruling R11). When a person who has held a membership is erased, Membership's erasure handler discards every stored members export (`membership.members-export`) through Core's `discardFiles`, whoever made it, so no file keeps their name until it expires. An erasure of someone who never held a membership leaves the exports alone.

## Membership fees, interface pass (5 December 2026)

- **Paying a fee.** The pay page shows the day its link lasts until in the theatre's time zone (it was the UTC date, a day early just after midnight in summer), and its state (to pay, checking, paid, closed) as a badge beside the scheme's name.
- **At the desk.** The fee being paid is a one-row list with Remove; the Add buttons in the results are outline.

## Cross-module review correction (5 December 2026)

- **The members list reads the number through the account scope** (rule X2). The member number, the joined date and the search by number now read every account in the scope, as `memberNumber()` does, so a membership the merge moved to the survivor still shows, finds and exports its number while the number row stays with the merged-away account.

## UI review proposals (6 December 2026)

Approved by Matt on 6 December 2026 (decisions 22 to 25).

- **Ending one's own membership** says "Membership ended" and refreshes the page's data, the header and the viewer in place (`refreshNuxtData()`), where it used to reload the whole app. A members' scheme's ending still closes the members' area at once: the refreshed viewer no longer holds the members' side, so the header drops its entry and a `/members` address is asked of the server again, which sends a non-member to My membership.
- **`::membership-schemes`** keeps a solid Join or Apply on a content page; My membership's are outline.
- **Applications waiting** have their own view, `/console/membership/waiting` (`MembershipWaiting`, every application, oldest first, and "Nothing is waiting" when empty). Members shows "3 waiting" in its header while any wait, and no longer draws the queue above its rows. The console home card and the old `/console/membership/applications` address lead to the view. There is still no sidebar entry: the count stays beside Members.
- **A scheme's page** puts Details first while the scheme is a draft and last once it has opened.

### Setup steps (MEM-45), 9 December 2026

Membership has two steps on the setup checklist. "Open the first membership scheme" is required and done once a scheme is open (`state = 'open'`). "Choose how members are verified" is optional and, since 10 December 2026 (week review ruling 19), done once a scheme is open and every open scheme's verifier is set up: a staff check or no check needs nothing more, a list needs its list to exist, and an email-domain check at least one domain. It opens the schemes, where the verifier is chosen. Before the ruling it was done only once any verification list existed, so a theatre that verified by staff check or by nothing never saw it done. Membership fees adds its own step (a price exists, optional).
