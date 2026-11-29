# 1. Scope

Elections covers every vote a theatre's members take by ballot: electing people to seats, deciding motions, and later honouring someone by a members' vote. Module id `elections`, stability experimental, story prefix EL. It requires nothing and uses `membership`, `governance`, `awards`, `communications` and `public-site`.

## In

- **Elections and their timetable**: notice given, nominations open and close, voting opens and closes (the number entitled is counted at the close), declaration, challenge window, final.
- **Contests** inside an election: seats to fill (a Governance post, or a position named in free text), or a motion with a threshold.
- **Nominations**: standing oneself or nominating someone who then accepts; a manifesto and a photo; proposers and seconders where the contest asks for them; the returning officer's decision on validity; withdrawal.
- **Eligibility**: who may vote and who may stand, each a list of `core.requirement` references, by default `fact:membership.voter` and `fact:membership.holder`.
- **The register**: the record of who has voted in one election and how (online or in person). There is no list made in advance: eligibility is checked live at the moment of voting, and a row is written when someone votes.
- **Secret ballots**: one ballot paper per voter per election, cast once, stored with no link to the voter; an optional receipt that lets a voter confirm their ballot is in the box.
- **Voting in the room**: the returning officer ticks a voter off the register when they take a paper ballot, enters papers for counting, or records a show of hands for a non-secret contest.
- **Counting**: single transferable vote (Scottish rules) for ranked contests, plurality (first past the post and block vote), approval, and motion thresholds; ties resolved by recorded lot; re-open nominations as a candidate; quorum.
- **Results**: provisional declaration, a challenge window, a final result applied to its subject, publication to members or the public.
- **The election log**: an append-only public record of what happened when, for scrutineers and any later complaint.
- **Turnout figures** for Reports, through `core.measure`.

## Out

| Not here | Where it lives |
| --- | --- |
| Posts, terms of office, the committee page, handover | Governance |
| Who is a member, the qualifying period before voting | Membership (`membership.voter`, setting `membership.voting.qualifying-period`) |
| Fellowships and commendations, and the committee's own vote on a nomination | Awards (its forms review round). A members' vote on an honour is a later Elections story through `awards.type` |
| Meeting agendas, minutes and attendance | Governance's document register; a meeting is only a date, time and venue on an election here |
| Proxy votes, weighted votes, delegates | Not supported. A later question if a constitution needs them |
| Polls, surveys and feedback with no secrecy or eligibility rule | Form builder |
| Hustings, debates, campaign rules and spending limits | Content pages written by the theatre; an election may link one |
| Public elections or any vote outside the theatre's own members | Never. This is an organisation's internal ballot |

## What Elections assumes of other modules

| Module | Assumes | Status |
| --- | --- | --- |
| Core and Identity | `core.requirement` with `fact:` references and `factHolders` for a fact that declares holders; `notify`; file slots; `core.record-resolver`; account scope, merge handlers and erasure handlers; `core.organisation.year-end`; `core.measure` | Built, except `core.measure` (Reports' contract, this round) |
| Membership | Fact `membership.voter` with a holders resolver (built, MEM-09); standing `membership.holder` | Built |
| Governance | Contributes subject kind `governance.post` to `elections.subject`; service `nextTerm(postId)`; announces `governance.post.vacant` | Agreed with the Governance thread, 23 November 2026 |
| Awards | Nothing now. Later contributes subject kind `awards.type` | Later story EL-44 |
| Communications | Optional. Elections contributes audience source `elections.register`; notices go through core's `notify` so Elections works with Communications off | Communications is specified, not built |
| Reports | Reads turnout through `core.measure`; refuses breakdowns smaller than the secrecy threshold | Agreed with the Reports thread |

## Glossary (words Elections owns)

| Word | Meaning |
| --- | --- |
| Election | A timetable under one returning officer, holding one or more contests, with one register and one ballot paper per voter |
| Contest | One question on the ballot paper: a set of seats to fill, or a motion |
| Seat | One place a contest fills. A contest with three seats elects three people |
| Motion | A proposal put to a yes, no or abstain vote, carried if it meets its threshold |
| Candidate | A person whose nomination is valid in a seat contest |
| Nomination | A request to be a candidate, by the person or by someone on their behalf, with its supporters and the returning officer's decision |
| Supporter | A proposer or seconder who confirms a nomination |
| Re-open nominations (RON) | An option on a seat contest that voters may prefer to any candidate. If it is elected the seat stays empty |
| Electorate | The requirement references that decide who may vote |
| Register | Who has voted in one election, checked live against the electorate at the moment of voting |
| Ballot paper | Everything one voter is asked in one election, cast once |
| Ballot | One voter's choices in one contest, as stored in the ballot box with no link to the voter |
| Ballot box | The ballots of one election, taken together |
| Receipt | A code shown to a voter once, by which they can confirm a ballot of theirs is in the box, without showing its choices |
| Returning officer | The person appointed to run one election; may not stand in it |
| Deputy, scrutineer, teller | Other officials of one election: a deputy can act for the returning officer; a scrutineer watches and may export ballots; a teller enters paper ballots |
| Count | One run of a counting method over a contest's ballots, with every stage recorded |
| Quota | Under single transferable vote, the number of votes that elects a candidate |
| Quorum | The least turnout for a result to stand |
| Result | The declared outcome of a contest: provisional, then final, or void |
| Challenge window | The time after declaration during which a result can be challenged before it is final |
| Election log | The append-only record of an election's notices, stages and decisions |
