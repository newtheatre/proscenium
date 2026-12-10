# 5. Screens

Productions has two homes. Staff work on core's production record in the console, where Productions adds tabs. The team works in a members' production workspace, because directors, stage managers and cast are members, not console staff; Rehearsals adds its tab there. The show report is also a live-mode screen for a phone in the wings. Everything follows Interface's conventions and Matt's rulings: Nuxt UI components, inline validation, archived items below a collapsible divider, right-click menus on list rows, toasts with Undo, durations as number and unit, settings on Admin > Modules reached from the page's cog.

## Inventory

| # | Screen | Address | Shell | Who sees it | Release |
| --- | --- | --- | --- | --- | --- |
| S1 | People tab: the team and the credits in one list (UI-47) | production record, tab People, in place of core's Credits | console | `productions.team.view`; the team's changes `productions.team.manage`, the credits' `core.production.edit` | First |
| S2 | Tasks tab | production record, tab Tasks | console | `productions.task.view` | First |
| S3 | Schedule tab | production record, tab Schedule | console | `productions.task.view` | First |
| S4 | Rights tab, with the licence form, fees, materials and the royalty return | production record, tab Paperwork, section Rights (UI-46) | console | `productions.licence.view`; editing `productions.licence.manage` | First |
| S5 | Show reports tab: each performance and its report's state | production record, tab Paperwork, section Show reports (UI-46) | console | `productions.report.view` | First |
| S6 | Show report tab on a performance | performance record, tab Show report | console | `productions.report.view`; writing `productions.report.write` | First |
| S7 | Licences: every licence across productions, filtered by state and return due | /console/programme/licences | console | `productions.licence.view` on any production | First |
| S8 | Show reports: outstanding and late across productions | /console/programme/show-reports | console | `productions.report.view` on any production | First |
| S9 | Production templates and the template editor (drag to reorder) | /admin/modules/productions/templates | Admin, behind the cog on Productions | `productions.template.manage` | First |
| S10 | Positions, by department, each with its training requirements | /admin/modules/productions/positions | Admin, behind the cog on Productions | `productions.position.manage` | First |
| S11 | Rights holders | /admin/modules/productions/rights-holders | Admin, behind the cog on Productions | `productions.licence.manage` on any production | First |
| S12 | Productions settings | Admin > Modules > Productions, and the cog on S7 to S11 | admin | `productions.settings.manage` | First |
| S13 | My productions: the productions I am on and my tasks across them | /members/productions | members | fact `productions.team-member` on any production | First |
| S14 | Workspace overview: next milestones, my tasks, latest show report, who to ask | /members/productions/<slug> | members | `productions.team.view` | First |
| S15 | Workspace team and contact sheet, with my own sharing switch | workspace, Team | members | `productions.team.view` | First |
| S16 | Workspace tasks | workspace, Tasks | members | `productions.task.view` | First |
| S17 | Workspace schedule | workspace, Schedule | members | `productions.task.view` | First |
| S18 | Workspace show reports, reading and writing | workspace, Show reports | members | `productions.report.view` | First |
| S19 | Workspace rights summary (state, billing wording, restrictions) | workspace, Rights | members | `productions.licence.view` | First |
| S20 | Show report on the night: tap timings, quick notes, submit | /live/show-report/<performance> | live | `productions.report.write` | First |
| S21 | Show call: half, quarter, five, beginners, clearance | /live/show-call/<performance> | live | `productions.show-call.run` | Later (Matt, 24 November) |
| S22 | Auditions: windows, slots, sign-ups, panel notes | workspace, Auditions | members | `productions.audition.manage` | Later (Matt, 24 November) |
| S23 | Audition sign-up | /members/auditions/<id> (or public, per audition) | members | any member | Later |
| S24 | Casting offer: accept or decline | /members/productions/offers/<id> | members | the person offered | Later |

Notifications (part 4) each have an email and an inbox item; none is a screen of its own.

## How the important screens work

**S1, the People tab (UI-47).** Productions' `core.record-tab` contribution `productions.team` names core's `credits` tab in `replaces`, so for anyone who may open the team it stands where Credits stood, labelled People, and `?tab=credits` and `?tab=productions.team` both open it; with Productions off, or for anyone else, core's Credits tab is unchanged. It reads the team (`GET /api/productions/<id>/team`) and core's credits (`GET /api/core/productions/<id>/credits`) and joins them by the credit each team member holds (`shared/people.ts`). One list, grouped by credit section in the vocabulary's order and, within a section, in the credits' order, because a credit with no team position has a section and no department. A row is a team member (name, position with character for cast, "Credited as" the credit's role where it differs from the position, with the printed name when it differs from the account's, joined, and who sees the credit: Public, Members or Hidden) or a credit with no current team row, marked "Credit only" and saying whether it is linked to an account. Lead, Under 18 and Training needed show as on S15. Rows drag into order within their section, or move from the menu, saving core's credit order for the whole section. The section's actions are "Add a person" (the team's slide-over, for leads) and "Add a credit only" (core's credit window, `ProductionCreditDialog`, which core's Credits tab opens too; removing and ordering go through core's `useProductionCredits`, the same as there). A row's menu offers Change position and Leaves the team (leads, current members), Add to the team (leads, a credited account not on the team, PD-07), Change the credit (core's window: person, printed name, role, section, who sees it), Move up and Move down, and Remove the credit, offered only for a credit no current team member holds, since a member's credit is kept in step by PD-09 and goes when they leave. The no-lead warning, the count of credited people not on the team, and core's "credits are not shown on the public page" notice sit above the list. A current member whose credit has gone shows in a "Not credited yet" group until the daily job restores it; people who left sit below the "Left the team" divider with their credit. The search box and department filter in the mock-up are not built: a list that is dragged into order is not filtered, and a credit with no team position has no department.

**S15, the team in the workspace.** Grouped by department in the vocabulary's order, a row per person: name, position (with character for cast), joined, a credit chip (Public, Hidden), and a warning chip "Training needed" for leads when the position's requirements are not met (Training's routes written under the row). For leads only, an "Under 18" chip beside anyone core says is under 18 today (PD-46, R3-25); it shows on S15 and the contact sheet on the same terms. Add person opens a slide-over: person picker (`core.account.search`), position (searchable dropdown), character when the position needs one, joined date, "Credit as ..." checkbox. Choosing a position with requirements the person does not meet shows an inline warning under the position field ("Not trained on the lighting desk: book the next session or record outside training"), and Add stays enabled. People who have left sit below a collapsible "Left the team" divider. A banner offers credited people who are not on the team. On S15, each row shows email and phone only for those sharing, and the signed-in person's own row has the switch "Show my email and phone to this team".

**S2 and S16, tasks.** A list with views as tabs (Open, Mine, Milestones, Done), search across all fields, Filters (department, owner, due), sort by due. A row shows a square checkbox, title, owner, due date (red when overdue), and a chip "Closes itself: Poster approved" for a rule. Ticking a box toasts with Undo. Right-click: Mark not needed, Reassign, Change date, Open. "Apply a production template" sits beside New.

**S4, rights.** One card per licence: work and authors, holder, a state chip, and the next action ("Apply", "Record the decision"). Granted licences show terms in a description list: performances, dates, capacity, recording, restrictions, billing wording with a preview of the line as it appears on the public production page ("On the public page" or, while not secured, "Shown once the licence is granted"), and any warning ("6 performances scheduled; licence covers 5"). Fees are a small table (kind, amount, due, settled). The return panel appears after the last performance: per performance tickets, figure and royalty, total, "Mark the return as sent".

**S10, positions.** A list grouped by department, a row per position with its lead and per-character marks and a "Requires" column of chips. The edit slide-over adds a "Requires training" multi-select (searchable, up to five) listing Training's competencies through `requirements.describe`; the field is hidden when Training is off, and existing refs then show as "Not checked: Training is off".

**S20, the show report on the night.** One column on a phone in live mode, large targets, working offline through live mode's queued writes. Top: the performance and the house count when known. Then a timing button for the next expected moment ("Act 1 up"), tapping records now; each recorded time is editable. A prefilled time from front of house shows "From front of house". Below: "Hold" and "Show stop" buttons, a department picker and a note box with an "Action for next show" switch, and the notes so far. Submit sits at the end, refused inline with what is missing.

_Diagram in the [planning doc](https://claude.ai/artifact/TaJ813JJiX2RWRyUKn64iF): S20 show report on the night, phone, live mode._

_Diagram in the [planning doc](https://claude.ai/artifact/TaJ813JJiX2RWRyUKn64iF): S16 workspace Tasks tab, desktop._
