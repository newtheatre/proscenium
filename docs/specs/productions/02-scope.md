# 1. Scope and glossary

Productions (`productions`) requires only `core`. It plans and records the working life of a production; it publishes nothing and takes no money.

## In scope

| Area | What it covers | Release |
| --- | --- | --- |
| Positions and departments | The theatre's list of positions (Director, Stage manager, Cast member), each in a department, marked lead or not, and optionally requiring training (a Lighting technician needs the lighting desk); a holder who does not meet it is flagged, never refused | First |
| Team | Who holds which position on a production, from when to when; every current team member has a core credit (public when credited, hidden when not), kept in step, so core's team fact covers the whole team | First |
| Contact sheet | The team's names and positions, with email and phone for those who chose to share them | First |
| Production templates | Named lists of tasks and milestones, each dated relative to the first or last performance, owned by a position, optionally closing itself | First |
| Tasks and milestones | A production's dated to-do list, applied from a template or added by hand, with owners, reminders and a weekly digest | First |
| Production schedule | One dated view of milestones, performances and what other modules contribute (rehearsal calls, loans due back) | First |
| Rights holders | Licensing agents and publishers, kept once and reused | First |
| Licences | Each licence a production needs: state, terms, restrictions, billing wording (shown on the public page through core's core.production.public-lines, C-75), fees with due dates, hired materials | First |
| Royalty return | The figure owed after the run, from box office figures through `core.measure`, and the date the return was sent | First |
| Show reports | Per performance: timings, a summary, notes by department, actions that become tasks; submitted, sent round, fixed after | First |
| Show call | The backstage board (half, quarter, five, beginners, clearance) as a live-mode screen that writes the show report's timings | Later (Matt, 24 November) |
| Auditions and casting | Audition windows and slots, sign-up, private panel notes, offers and acceptances that make team members | Later (Matt, 24 November) |

## Out of scope, and who owns it

| Not here | Owner |
| --- | --- |
| The production record, its performances, public credits, poster and page | Core |
| Rehearsal calls, availability, call sheets, rehearsal reports, rooms for rehearsal | Rehearsals (spec 5), which requires this module |
| Risk assessments, licence agreements and any other document, their versions, review and sign-off | Governance's document register (spec 6) |
| Budgets, spend, expense claims, paying a licence fee | Budgets and claims (spec 8) |
| Invoices from a rights holder | Invoices and exports (spec 9) |
| Visiting companies, hirers, festival acts, their agreements and settlements | Companies (spec 3) |
| Proposals, calls for entries, choosing the season | Programme planning (spec 1) |
| Props, costume and kit, loans and pull lists | Inventory (spec 11) |
| Box office figures and the reports screen | Box office through `core.measure`; Reports (spec 12) |
| The night report, front of house timings, incidents and anything about a person's welfare | Front of house. A show report links to "Report an incident" and never records one |
| Training a person needs for a position | Training, through `core.requirement`. Productions stores the requirement refs on a position and asks Training for the answer; Training keeps the records |

## Assumptions about other modules

1. Core exports `listCredits`, `addCredit`, `updateCredit` and `removeCredit` as unit-of-work services that check no ability (C-68, agreed with Festival-ready changes). Credits may gain a `performance_id`; Productions always works with production-wide credits.
2. Core's `readMeasure(id, { scope, by, from, to })` answers box office figures (`box-office.gross`, `box-office.net`, `box-office.net-of-vat`, `box-office.tickets-sold`), unavailable rather than nought when Box office is off.
3. Front of house announces `front-of-house.timing.recorded` { performanceId, timingId, kind, at } on record and correction (FH-53).
4. Rehearsals announces `rehearsals.call.published`, `.changed` and `.cancelled` with { callId, productionId, kindSlug, startsAt, endsAt }.
5. Governance announces `governance.document.signed-off`, `.filed` and `.lapsed` with { documentId, kind, recordType, recordId }, and draws the Documents tab and the readiness lines for kinds Productions declares.
6. Programme planning announces `programme-planning.entry.accepted` with { entryId, seasonId, productionId, rightsStatus }, after core has made the draft production with the proposed team as credits.
7. Identity holds each account's display name and phone; Productions reads them through Identity's account services and stores neither. Under 18s (Integration ruling R3-25, assumed until Matt answers its question; Identity's fact C-74): Productions calls core's ageStatus(person, on) and shows an "Under 18" marker beside a team member on the team, contact sheet and workspace, never on a public credit or an export. When core's core.under-18.latest-finish (Identity's, beside C-74, shared with Rehearsals) is set, a get-out milestone or a schedule entry ending after that time warns the leads; the key ships unset. No parental contact is stored.
8. Core declares the code point `core.production.public-lines`, read(productionId) returning { text, placement, order }[], public data only, and draws it on the public production page (C-75, Festival-ready changes; agreed with Integration 24 November). Lines are short billing text, separate from C-69's production sections.
9. Training answers through the kit's `requirements.check(accounts, refs, at, whenUnavailable)` and `requirements.describe`, with refs `training:<competency id>` and a verdict met or not-met with a reason listing up to three routes (Training C1 to C4, TR-23, TR-37). Training never blocks: the host chooses the consequence. Its events `training.record.awarded`, `.lapsed`, `.cut-short` and `.revoked` only say to ask again.

## Principles

1. **The working side, never the public side.** Productions draws no public page. What the public sees reaches core's page through core's own services and points: credits through C-68, billing wording through core.production.public-lines (C-75), where core's rules apply.
2. **Authority follows the team.** Holding a lead or stage management position on a production gives the authority it needs on that production through facts, and leaving the team takes it away. Nobody is granted a role to run one show.
3. **A task closes itself when another module knows it is done.** The poster, the licence, the risk assessment and the technical rehearsal are recorded once, where they belong, and tick the milestone.
4. **A licence's terms are terms, not money.** Agreed fees are integer minor units on the licence; money moves only in Finance, through Budgets.
5. **A submitted show report is fixed.** Later words are addenda beside it, as with Front of house's night report.
6. **About the show, not a person.** Show report notes describe the performance; anything about a person goes to Front of house's incident log.

## Glossary

Words this module owns.

| Term | Meaning |
| --- | --- |
| Department | A part of the company: creative, cast, stage management, lighting, sound, video, set, props, costume, hair and make-up, music, production. A core vocabulary, `core.department`, owned by core and shared with Rehearsals, Budgets and Inventory (Integration ruling R3-07: these twelve terms are kind production; Budgets' six organisation terms are kind organisation, and Productions' pickers show kind production only) |
| Position | A job on a production, such as Director or Deputy stage manager, in one department. Never "role", which is Identity's word, and never "duty", which is Front of house's |
| Lead position | A position whose holder runs the production with others (Producer, Director, Stage manager, Production manager by default) |
| Team | Everyone holding a position on a production. A person may hold two positions (Director and Cast member) |
| Team member | One person in one position on one production |
| Credit | Core's public line "Role: Name". Every current team member has one, public or hidden; a credit need not have a team member (an archive credit) |
| Production template | A named set of tasks and milestones a production is started from. Always qualified, because "template" alone is ambiguous across modules |
| Task | Something to do by a date, owned by a position or a person |
| Milestone | A dated point in a production's life (rights secured, poster approved, technical rehearsal, get-out) that is done or not. Shown on the schedule |
| Closes when | The rule that ticks a task or milestone from something another module reports |
| Rights holder | Whoever licenses the work: a publisher, a licensing agent, an author |
| Licence | Permission to perform one work (or its music, or hired materials) for this production, with its terms |
| Billing wording | The words a licence requires on publicity and programmes ("by arrangement with...") |
| Royalty return | The statement of performances, tickets and takings owed to a rights holder after the run, with the royalty due |
| Show report | The stage manager's record of one performance |
| Show call | The calls before and during a performance: the half, the quarter, the five, beginners. Later |
