# Elections: specification

Nov 23, 2026 · @Matthew Adcock

## Summary

Elections is a new, switchable module that lets a theatre's members elect people and decide motions by secret ballot, online, in the room, or both, with a count anyone entitled can rerun and get the same answer. It was split from Governance in the third round because a secret ballot, its eligibility rules, counting methods and audit trail are a job of their own; Governance keeps posts and terms of office and receives each winner through a point.

The shape in one paragraph: an **election** is a timetable (notice, nominations, voting, declaration) holding one or more **contests**. A contest either fills seats (a committee post, or a free-text position) or decides a **motion**. People stand by **nomination**, optionally with supporters. Each vote is recorded in a **register**, and eligibility is checked live against a requirement, by default Membership's `membership.voter` fact, at the moment each person votes; nothing is listed in advance. A voter's ballot paper is cast once, in one unit of work that writes their register row and drops their choices into a ballot box with no link back to them. After voting closes the **returning officer** runs the **count** (single transferable vote by default, first past the post, approval or a motion's threshold), declares a provisional **result**, and after a challenge window the result becomes final and is applied to its subject, such as starting a Governance term.

### Headline decisions

| Matter | This spec says | Where argued |
| --- | --- | --- |
| Module | `elections`, requires nothing, uses `membership`, `governance`, `awards`, `communications`, `public-site` | 1. Scope |
| Secrecy | Register and ballot box are separate tables written in one batch; ballots have random ids, no timestamps and no physical insert order; nobody using the app can link a voter to a ballot | 2. Data model, rule B1 to B9 |
| Threat model | Secret from every user of the app, including Owners and administrators; not from whoever holds the Cloudflare account and its database history | 9. Question 3 |
| Changing a vote | Not allowed once cast | 9. Question 4 |
| Counting | Pluggable through a point; four methods shipped: STV (Scottish rules), plurality, approval, motion | 3. Counting |
| Re-open nominations | Offered on every seat contest by default | 9. Question 5 |
| Who runs it | A returning officer appointed per election, by fact, never a standing role; may not stand | 6. Abilities |
| Subject of a contest | An opaque reference through the point `elections.subject`; Governance contributes `governance.post` | 4. Interface |
| Result | Provisional at declaration, final after a challenge window, then applied in the same unit | 3. Result life cycle |

### Counts

12 tables, 18 settings, 10 abilities, 4 facts, 2 points declared, 22 screens, stories EL-01 to EL-46 (11 gate, 23 first release, 12 later), 24 never-regress tests, 10 questions for Matt, all answered on 24 November 2026.

### Reading the tabs

The nine numbered tabs follow the first round's format. Tab 9 records Matt's answers of 24 November 2026. Nine were as recommended: online voting closing at the general meeting with paper in the room, Scottish STV, the threat model as written, no changing a vote, re-open nominations on by default, results to members, the proposed defaults, an account to vote now with an emailed link later, and honours later as an option. Question 8 went the other way: eligibility is live, checked at the moment of voting, so there is no register built in advance and turnout's base is the number entitled when voting closes (eligible_at_close). Because question 1 chose online voting with the meeting, Elections is first release for NNT. Operational numbers ship as proposed values; a key with no proposed value ships unset (CLAUDE.md, the order of work).

## Where it sits

_Diagram in the specification doc: where Elections sits · 6 neighbours, all soft._

Elections reads who may vote and stand from Membership through `core.requirement`, never Membership's tables. Governance and, later, Awards decide what a result does by contributing a subject kind. Reports sees only turnout. Boundaries were agreed with the Governance thread on 23 November 2026; Reports' figures follow its `core.measure` contract.
