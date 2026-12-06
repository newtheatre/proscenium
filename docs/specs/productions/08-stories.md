# 7. Stories

Forty-four stories, PD-01 to PD-45 with PD-43 folded into PD-27: 6 gate, 30 in the rest of the first release, 8 later. Matt's answers of 24 November moved the training requirement on positions (PD-42) into the first release and made billing wording reach the public page through core (PD-27, C-75). The prefix PD is new (no spec uses it). The gate is what Rehearsals waits on, and can be built ahead of the rest. Each story is done when the rules it cites in part 3 pass their tests in part 8.

## Gate

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| PD-01 | As a technical manager, I keep the theatre's positions, each in a department and marked lead or not | The fifteen seeded positions and twelve departments exist; positions can be added, edited, sorted, archived and restored; a department in use cannot be deleted | Core vocabularies |
| PD-02 | As a producer, I add people to my production's team and they leave it when they go | A team row is made for an account with a position (and a character when needed); the same person may hold two positions; leaving sets `left_on` and keeps the row; every current member has a core credit, public when "Credit as" is ticked and hidden when not | Core credit services (C-68) |
| PD-03 | As a stage manager on a team, I get the authority my position carries without anyone granting a role | `productions.team-member`, `.team-lead` and `.stage-management` answer as part 3 says, from stored dates; they stop after leaving and after core's standing period | PD-02; Foundations facts |
| PD-04 | As Rehearsals, I list a production's team | `listTeam` and `teamPositionsOf` answer as part 4 says, in display order, through the account scope | PD-02 |
| PD-05 | As a team member, I open my production's workspace from My productions | /members/productions lists current productions I am on; the workspace shows Overview, Team, Tasks, Schedule, Show reports and Rights by ability, then every `productions.workspace-tab` contribution | PD-03; Interface members shell |
| PD-06 | As a team member, I see one schedule of everything dated on the production | The Schedule tab merges milestones, performances and every `productions.schedule-entry` contribution by date; a contribution that fails shows as unavailable, never as empty | PD-05 |

## First release

### Team

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| PD-07 | As a producer, I am offered people already credited on the production as team members | Credited accounts with no team row are listed with Add and a matched position; nothing is added without a press | PD-02 |
| PD-08 | As a team member, I choose whether my email and phone show on the team's contact sheet | The switch is mine alone, per production, off by default; nobody else can see or change it; the sheet reads Identity at the moment it is drawn; the setting off hides every contact | PD-05 |
| PD-09 | As a producer, I change someone's position or character, and the credit follows | "Update the credit too" changes core's credit in the same unit; leaving offers "Remove the credit"; the daily job re-creates a hidden credit removed in core for a current member | PD-02 |
| PD-10 | As a person added to a team, I am told, and other modules hear of it | `productions.team.added` reaches the person; `productions.team-member.added` and `.left` are announced with ids only | PD-02 |
| PD-42 | As a theatre, a position can require training | A position carries up to five `core.requirement` refs (TR-23); adding, moving or re-checking someone who does not meet them at the later of today and the first performance warns in the form with `requirements.describe` and Training's routes, and flags the row for leads; nothing is ever refused; with Training off nothing is flagged; Training's record events trigger a re-check | PD-01, PD-02; Training's requirements.check (Matt, 24 November) |
| PD-46 | As a lead, I see who on the team is under 18 and which performances finish late for them | With `team.manage` on the production, an "Under 18" chip shows beside each current member core's `ageStatus` answers under-18 for today, on the team, the workspace team and the contact sheet; nobody else sees it, and never on a credit or an export. Once `core.under-18.latest-finish` is set, a performance on the workspace schedule that ends after it on its day names the members under 18 that day. Never a refusal | PD-02, PD-06; core `ageStatuses` (C-74, R3-25) |

### Tasks and milestones

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| PD-11 | As a technical manager, I keep production templates and choose a default for each kind of production | Templates and their items can be created, reordered by dragging, archived; one default per kind; references in "closes when" are validated on save | PD-01 |
| PD-12 | As a producer, I start my production's tasks from a template | Applying makes one task per item with dates from the anchor; applying again adds nothing twice; the kind's default applies itself when a production is created or an entry accepted | PD-11 |
| PD-13 | As a producer, my task dates follow the performances | A moved, added or cancelled performance redates every open unpinned task in one statement; a typed date never moves | PD-12 |
| PD-14 | As a team lead, I manage the task list | Views, search, filters and sort as part 5 says; create and edit tasks with an owner by position or by name; right-click menu; ticking toasts with Undo | PD-05 |
| PD-15 | As a team member, I tick off my own tasks | A task owned by my position or by me can be marked done or not needed (with a reason); another's is refused by the service; two people ticking at once record one | PD-14 |
| PD-16 | As a producer, tasks close themselves from what Productions knows | `licence:secured`, `licence:return-sent`, `team:<position>` and `reports:all-submitted` close and reopen as part 3 says | PD-14, PD-21, PD-31 |
| PD-17 | As a producer, tasks close themselves from core and Box office | `core:published`, `core:poster` and `box-office:on-sale` close on the events named; with Box office off, the reference shows as not available and closes nothing | PD-14 |
| PD-18 | As a producer, tasks close themselves from Governance and Rehearsals | `document:<kind>` and `call:<kind>` close on the events, reopen on lapse or on the last call's cancellation, and only reopen what they closed | PD-14 |
| PD-19 | As a task owner I am reminded; as a lead I get a digest | One reminder a day per person listing tasks due within the setting; the digest goes daily, weekly on the day set, or never | PD-14 |

### Rights and licences

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| PD-20 | As a producer, I keep the rights holders we deal with | Rights holders can be added, edited, archived; a licensing email is personal data and found by staff for a data request | none |
| PD-21 | As a producer, I record each licence my production needs and its progress | The life cycle in part 3 with its required fields; held-by-company only on visiting or hire; an accepted entry makes a licence from `rightsStatus`; `productions.licence.state-changed` is announced | PD-20; Programme planning's event |
| PD-22 | As a producer, I am warned when the performances outgrow the licence | Too many performances, dates outside the licence or capacity over its limit show as a warning and a readiness line, never a refusal | PD-21 |
| PD-23 | As a theatre, I choose whether an own production can be published before its rights are secured | Warn leaves a needed readiness line; refuse makes core's publish fail naming the licence; visiting and hire productions are never stopped | PD-21; core.change-guard |
| PD-24 | As a producer, each fee is on record and Budgets hears of it | Fee lines are made by basis; each create and change announces `fee-due` with the fee's id and money in minor units; a withdrawal announces `fee-withdrawn`; nothing here moves money | PD-21 |
| PD-25 | As a producer, I track hired scripts and scores and return them on time | Materials with quantity and due-back date; a reminder before; overdue shows on the health check; due-back dates are on the schedule | PD-21, PD-06 |
| PD-26 | As a producer, I send the royalty return with the right figure | The estimate updates daily through `readMeasure`; the return lists each performance's tickets, figure and royalty as part 3 calculates; figures can be typed when unavailable; marking it sent fixes the snapshot; `productions.licensing-return` is contributed to `reports.report` | PD-21; Reports' `core.measure` |
| PD-27 | As a producer, the billing wording shows on the public production page by itself | Productions contributes core.production.public-lines: one line per secured licence with billing wording, placement credits, read live; a withdrawn or refused licence's line disappears at once; the Rights tab previews it; nothing is copied into the description (Matt, 24 November) | PD-21; core C-75 |

### Show reports

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| PD-28 | As a stage manager, I write the show report for a performance | One report per performance; timings, summary and notes by department; a note is corrected by an append-only correction; not offered for a cancelled performance | PD-03 |
| PD-29 | As a stage manager, the times front of house recorded are already in my report | `front-of-house.timing.recorded` fills the mapped timings marked as from front of house; a correction updates a prefill but never a typed time | PD-28; FH-53 |
| PD-30 | As a stage manager in the wings, I record the report on my phone without signal | The live-mode screen of part 5; writes queue offline and replay in order; the next expected timing is one tap; the page ships its core.practice-scenario and sample performance (Practice mode Q5: the build refuses a /live page without one) | PD-28; Interface live mode |
| PD-31 | As a stage manager, I submit the report and it is fixed | Submit needs the first act up and the last act down, or a show stop; the snapshot is fixed; action notes become tasks; afterwards only addenda; two submits at once record one | PD-28 |
| PD-32 | As a team member, I receive the show report | Distributed automatically or by hand to holders of `report.view`, each department's notes first for its own members; the visibility setting limits the team; `show-report.submitted` is announced | PD-31 |
| PD-33 | As a production manager, outstanding show reports are chased | After the due period the writer, then the production's stage management, are told; the console list shows late reports | PD-31 |

### Everywhere else

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| PD-34 | As console staff, I see the production's working state on its record | Record tabs, facts, readiness lines and list columns of part 4 appear by ability; the home card, the Tonight tile, the quick action and `core.measure` figures answer | PD-14, PD-21, PD-31 |
| PD-35 | As a theatre using Governance and Companies, the documents and the company's view join up | The two document kinds are contributed with their options; a company contact sees the production's tasks and show reports on its engagement page | Governance; Companies |

### UI/UX pass 3 (6 December 2026)

Matt approved these from the third UI and UX pass (proposals 4, 5, 10, 11 and 13 of the productions and programme review).

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| PD-47 | As a lead, applying a second template does not make the same tasks twice | The Tasks tab's apply dialog lists the template's items whose title the production already has from another template, with "Skip these" on by default; skipped, they are left out; with nothing in common the template applies at once as before | PD-12 |
| PD-48 | As console staff, the overdue card says which productions are behind | The home card names up to three productions with overdue tasks, most first, each only for somebody who may see its tasks, each opening its Tasks tab on Overdue; the tab reads `?due=` from the address | PD-34, PD-14 |
| PD-49 | As a stage manager, live mode knows how many acts the show has | The act count comes from the production's first report submitted after a whole show (not one stopped); once known, the last act's down reads "Curtain down" and no further act is offered as the big button, with a quieter button for an act beyond the count; before any such report, act by act as before | PD-30 |
| PD-50 | As a producer of new writing, the rights tasks are not mine to tick | When Programme planning accepts an entry whose proposal said it needs no performing rights, the kind's default template's items that close on `licence:secured` are made on the new production already "Not needed: new writing, per the proposal"; the default template still applies itself on the first performance and skips them; a lead reopens them like any other task | PD-12; Programme planning's `entry.accepted` |
| PD-51 | As a team member, a finished run keeps its dates | My productions takes each production's dates from its scheduled and completed performances, and lists productions whose run is over below an "Over" divider, the latest first | PD-05 |

## Later

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| PD-36 | As a stage manager, I run the show call: half, quarter, five, beginners | The live screen records each call as a timing of the show report, with a clock to the next; it ships its own core.practice-scenario and sample set | PD-30 (Matt, 24 November) |
| PD-37 | As a stage manager, I see front of house's clearance on my show call | A `clearance` timing from front of house appears on the show call as it is tapped | PD-36; Front of house |
| PD-38 | As a director, I open auditions with slots | Audition windows, slots with places, members or public visibility | PD-02 (Matt, 24 November) |
| PD-39 | As a member, I sign up for an audition slot and answer its questions | Sign-up with the form slot's questions; a full slot refuses; a confirmation and reminder | PD-38; forms |
| PD-40 | As a panel, we keep private audition notes that are erased on time | Notes seen only by `audition.manage` on the production, read audited, erased by the retention setting | PD-38 |
| PD-41 | As a director, I offer parts and an accepted offer joins the team | Offers with a respond-by time; accept makes a team member and credit; lapsed offers close themselves | PD-38, PD-02 |
| PD-44 | As a team member, I subscribe to my production's schedule | A private calendar feed of the schedule, revocable | PD-06 |
| PD-45 | As a producer, I start a production from a past one | "Copy tasks from a past production" makes a production template from its tasks, dated by the same anchors | PD-12 |

## Order

1. **Gate:** PD-01, PD-02, PD-03, PD-04, then PD-05 and PD-06. Rehearsals can build on PD-04 and PD-05.
2. **Tasks before rights:** PD-11 to PD-15 give a producer value on their own.
3. **Show reports** can run in parallel with rights; PD-29 waits on FH-53.
