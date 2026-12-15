# Productions: specification

Nov 23, 2026 · @Matthew Adcock

Productions (`productions`) is a switchable module, requiring only the core, that runs a theatre's own show from acceptance to get-out: who is on the team, what must be done by when, whether the rights are secured and on what terms, and what happened at each performance. It is spec 4 of the third round, written to the shared brief and the map doc's section "The third round of specifications".

**Why it exists.** Today a producer at NNT keeps the team on a spreadsheet, the deadlines in their head, the licence in an email thread and the stage manager's show reports in a shared drive. Core already holds the public side (the production record, performances, credits); this module holds the working side that never reaches the public page.

**Four parts, one job.** A producer does all four, which is why they stay one module (the map doc split rehearsals away because those are a stage manager's job and lean on Spaces):

| Part | What it holds | First release? |
| --- | --- | --- |
| Team | Everyone working on the production, each in a position (Director, Stage manager, Lighting designer, Cast) that may require training, with facts that give the leads and stage management their authority, and credits kept in step | Yes |
| Tasks and milestones | A production template turned into dated tasks and milestones, some of which tick themselves when another module reports the thing done | Yes |
| Rights and licences | Each licence a production needs, its state, its terms, its billing wording (placed on the public page through core, C-75), its fees and hired materials, and the royalty return | Yes |
| Show reports | The stage manager's report for each performance: timings, notes by department, actions that become tasks; fixed once submitted | Yes |
| Show call | The backstage board FH-36 (half, quarter, five, beginners, clearance), moved here from Front of house | Later (Matt, 24 November) |
| Auditions and casting | Audition sign-up slots, casting offers and acceptances, owned here by Matt's ruling | Later (Matt, 24 November) |

**Boundaries agreed with the other threads on 23 November.**

- **Core** keeps the production, its performances and its public credits. Productions writes credits only through core's credit services (story C-68 in Festival-ready changes).
- **Rehearsals** (spec 5) requires Productions: it calls `listTeam`, uses core's shared department vocabulary `core.department`, and maps its abilities to the team facts. It owns calls, availability, call sheets and rehearsal reports.
- **Governance** (spec 6) owns every document, including risk assessments and licence agreements. Productions declares the document kinds; Governance draws the Documents tab and its readiness lines.
- **Budgets and claims** (spec 8) owns all money spent. Productions records only a licence's agreed terms and announces each fee as it falls due.
- **Companies** (spec 3) owns visiting companies and hirers. Rights holders stay here. For visiting work the licence is the company's.
- **Programme planning** (spec 1) hands over an accepted entry by event; **Reports** (spec 12) supplies box office figures through `core.measure` and draws the licensing return; **Inventory** (spec 11) owns loans and pull lists.

The first release is a module NNT can switch on for one production and use without any other third-round module: every link above is a `uses`, contributing nothing when the other side is absent.

**Matt's answers, 24 November.** All eight questions are answered. Six went as recommended: the show call and auditions and casting are later Productions slices, the contact sheet is opt-in per person, show reports go to the whole team with a setting to narrow, royalties default to net of VAT per licence, and publishing before rights are secured warns. Two changed the first release: billing wording reaches the public page through core's point `core.production.public-lines` (C-75), and a position can require training from the first release (PD-42), warning rather than refusing.

## Reading this doc

The nine parts follow the first round's format, one tab each, then Sources. Ids: module `productions`; tables `productions_`; id prefixes checked against Foundations' index on 23 November; stories PD-01 onwards (PD is unused across the specs). Words owned by other modules are used as they define them.

| Count | Number |
| --- | --- |
| Tables, first release | 12 |
| Tables, later slice (auditions and casting) | 4 |
| Abilities | 17 (3 later) |
| Facts | 3 |
| Points declared | 2 |
| Settings | 11 (1 later) |
| Stories | 44: 6 gate, 30 first release, 8 later (PD-43 folded into PD-27) |
| Named tests | 52 |
| Questions for Matt | 8, all answered 24 November |
