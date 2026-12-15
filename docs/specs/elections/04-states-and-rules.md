# 3. States and rules

Three records have a life cycle worth drawing: the election, the nomination and the result. A ballot has none: it is written once and never changed. Every rule below is enforced in the module's service, on the statement where it guards a contended write (0003), and refused with a code named `elections.<rule>`.

## The election

_Diagram in the specification doc: election life cycle · 9 states, 2 officer moves._

The task `elections.advance-elections` runs every five minutes and moves an election when its time has come, so a returning officer cannot open or close voting late by forgetting.

| From | To | By | Guard |
| --- | --- | --- | --- |
| draft | scheduled | Returning officer, "Publish the notice" | E1 to E4 |
| scheduled | nominations | Task at `nominations_open_at` | None. An election with only motions skips to candidates |
| nominations | candidates | Task at `nominations_close_at` | Every nomination still awaiting support or acceptance lapses to withdrawn (N6) |
| candidates | voting | Task at `voting_opens_at` | Every submitted nomination decided (N6); every seat contest has at least one valid candidate or RON, else see E6 |
| voting | closed | Task at `voting_closes_at` | None. Voting cannot close early (E7) |
| closed | declared | Returning officer, "Declare" | Every contest has a result (D1) |
| declared | final | Task when the challenge window ends, or returning officer at once if the window is 0 | No open challenge (D4); runs apply (D6) |
| any before final | cancelled | Returning officer with `elections.election.manage` | Reason given; notice sent; ballots, if any, deleted in the same unit |

**E1.** A returning officer is appointed and is not a nominee, proposer or seconder in this election; appointing someone who is, or nominating the returning officer, is refused (`elections.official-conflict`).

**E2.** Times run forward: notice, nominations open, nominations close, voting opens, voting closes, and voting lasts at least `elections.voting.shortest`. All are Europe/London times on screen and stored as instants (0014).

**E3.** The notice is published at least `elections.notice.least` before nominations open (or before voting opens when there are no seat contests). The theatre's constitution usually sets this; the setting is its floor.

**E4.** The electorate's references all resolve through `core.requirement`, and every one is a fact with a holders resolver, so the number entitled can be counted exactly when voting closes (R5). Other requirements are refused at publishing (as built, 1 December 2026).

**E5.** Once scheduled, contests, electorate and times can change only while the stage they affect has not begun, and every change is a log entry and a notice to those already told. A contest can be withdrawn until voting opens.

**E6.** A seat contest with fewer valid candidates than seats when nominations close: with RON on, it goes to the ballot (voters may elect RON); with RON off and no candidates it is withdrawn and its seats are reported unfilled; with fewer candidates than seats and RON off, they are returned unopposed at declaration with no ballot.

**E7.** Voting can be extended, never shortened, while it is open, by the returning officer with a reason; the log and a notice say so. An extension past the meeting time is refused.

## Nominations

_Diagram in the specification doc: nomination life cycle · 7 states._

A declined acceptance or a declined supporter does not end a nomination by itself: the nominee can ask someone else to support until nominations close.

**N1.** A nominee meets the contest's `candidate_refs` (`whenUnavailable: 'not-met'`, since standing is a benefit) when they submit and again when nominations close; failing the second check rejects the nomination with the reason the source gave.

**N2.** One live nomination per person per contest. A person may stand in several contests of one election unless `elections.nominations.one-contest` is on.

**N3.** Nominating someone else creates the nomination in awaiting-acceptance; only the nominee can accept, and a nominee who declines ends it. The nominator chooses the nominee by name from a picker that lists only people the election's electorate includes now, by name alone; no email address is needed (amended 6 December 2026).

**N4.** Supporters must meet the electorate when they confirm, must not be the nominee, and confirm by their own action. A person may support as many nominations as `elections.nominations.supports-per-person` allows (default no limit).

**N5.** A nomination is submitted when it has its acceptance and its confirmed supporters. The returning officer marks it valid or rejected, with a reason shown only to the nominee; a rejection can be reversed until nominations close.

**N6.** At close, anything not yet submitted lapses to withdrawn; submitted but undecided nominations stay for the returning officer, and voting cannot open until each is decided.

**N7.** A candidate may withdraw until voting opens. After that, withdrawal is recorded and the count treats them as excluded before the first stage; their name stays on the paper with "Withdrawn" beside it.

**N8.** Ballot names, manifestos and photos are visible to the electorate from the moment nominations close, never before (so an early nominee is not a target).

## The register

**R1.** The register is live (Matt, 24 November 2026): nothing is built in advance and no list of the electorate is fixed. Whoever meets the electorate at the moment they vote may vote; a membership that starts during voting counts, and one that lapses before the person votes does not.

**R2.** Eligibility is checked through `core.requirement` (`whenUnavailable: 'not-met'`) when the person opens their paper and again immediately before the cast unit is built; the register row is written in that unit (B1). A source that is unavailable refuses the paper with its reason rather than letting it through.

**R3.** An official may add a person (with a reason, for a membership the list missed) or strike one off (with a reason), until voting closes, never someone who has voted. Each is a log entry with numbers only; the account is in core's audit.

**R4.** Nobody sees who has or has not voted except through the in-person check (the returning officer, deputy or teller searching one name to hand over a paper) and the register export after the election is final. Counts of how many have voted are visible to officials throughout.

**R5.** When voting closes the task counts the accounts entitled at that moment (`factHolders` of the electorate's facts, intersected, plus rows officials added, less rows struck off) and writes `eligible_at_close` once. Turnout is papers cast over that number, and a quorum given as a share uses it. While voting is open, officials see the same count worked out live, labelled "entitled now".

## Casting a ballot

_Diagram in the specification doc: casting a ballot paper · 2 statements, 1 batch._

**B1.** One ballot paper per voter per election. The cast unit's first statement writes the voter's register row as voted: an insert that, on the unique election and account (in the account scope), updates only a row not yet voted and not struck off, with `.expect(1)`. A second attempt, a race between two devices, or a paper ballot after an online one all change no row, fail the guard and write nothing (`elections.already-voted`).

**B2.** The same unit inserts one ballot per contest on the paper (blank where skipped) with random ids, then commits. Either the voter is ticked and every ballot is in the box, or neither.

**B3.** No time is stored with a ballot or with the register's voted mark; the unit writes no audit detail about choices and announces no event. The kit's audit entry for the cast route records only "voted in election X", which the register already says.

**B4.** Each ballot's choices are checked by the method's `validate` before the unit is built: known nomination ids or `ron` only, no repeats, at most the seats for plurality, any number for approval, a strict ranking for STV, one of yes, no or abstain for a motion. An invalid paper is refused whole.

**B5.** The voter sees a review of their choices and confirms once; the paper is sent with an idempotency key so a retry after a dropped connection cannot cast twice.

**B6.** With receipts on, the unit stores the hash of one random receipt code on each ballot of that paper and shows the code once. The receipt check page answers only "this receipt is in the box for these contests". The code is never emailed, stored in the clear or logged.

**B7.** A ballot cannot be changed or withdrawn once cast (question 4).

**B8.** In person: a teller or the returning officer finds the person, sees their eligibility checked live, and marks them voted with channel in-person before handing over a paper; the same guard as B1 refuses someone who voted online. Papers are entered later by a teller as ballots with `source: paper` in batches of at least the minimum group, shuffled before insert.

**B9.** Nobody, including the Owner, has an ability that reads one ballot with anything that identifies its voter; the ballot export (scrutineers, after declaration) is shuffled and carries choices only.

## Counting

A count is a pure function of the ballots, the method and its version, the seats and the tie draws: run twice on the same ballots it gives the same stages and outcome.

_Diagram in the specification doc: counting one contest · 1 decision, 1 wait for a lot._

**C1.** Counting begins only when the election is closed and, for paper ballots, when the returning officer marks paper entry finished.

**C2.** Methods are contributions to `elections.method`. Four ship:

| Method | Ballot | Seats | How it counts |
| --- | --- | --- | --- |
| `stv` | Ranked, any number of preferences | 1 or more; one seat is the alternative vote | Scottish STV as in the Scottish Local Government Elections Order 2007: Droop quota, surpluses transferred at fractional value from the last parcel, values truncated to five decimal places, lowest excluded |
| `plurality` | Mark up to the number of seats | 1 or more (block vote) | Most marks win |
| `approval` | Mark any number | 1 or more | Most marks win |
| `motion` | Yes, no or abstain | 1 | Carried when yes divided by yes plus no meets the threshold; abstentions and blanks are not counted |

**C3.** RON is an option like any candidate. If RON would be elected, its seat is reported unfilled and the stages continue for the other seats.

**C4.** Each count stores a digest of the sorted ballots it read; a recount with the same digest that disagrees is a defect and fails loudly.

**C5.** Ties. STV first breaks a tie by the earlier stage at which the tied options differed, as the Order requires; plurality and approval have no earlier stage. A remaining tie stops the count and asks the returning officer to resolve it by lot, either drawn in the app (a cryptographic random choice, recorded) or drawn in the room and entered. The count then resumes from that stage.

**C6.** Quorum is checked on turnout (register rows voted) against the election's quorum, a share being taken of eligible_at_close (R5). An inquorate contest gets a result with `quorate: false`, every seat unfilled, motion not carried, and nothing applied.

**C7.** A contest with no ballot (unopposed, or a show of hands) gets no count; a show of hands uses the latest tally row.

## The result

_Diagram in the specification doc: result life cycle with a challenge · provisional, final, void._

| State | Means | Moves to |
| --- | --- | --- |
| provisional | Declared and published to the result's audience; the challenge window runs | final, void |
| final | Stands; applied to its subject | nothing |
| void | Set aside by the returning officer with a reason, after a challenge | A new count or a new election; the void result stays visible |

**D1.** Declaration covers every contest of the election at once, so no result is known early.

**D2.** Candidates are told by notice the moment results are declared; the public or members' page shows them at the same time.

**D3.** A challenge is a note to the returning officer from anyone who voted or any candidate within the window; it is recorded in the log (numbers only; the text is in the returning officer's inbox, not the log).

**D4.** While a challenge is open, the task does not make results final. The returning officer answers it by dismissing (the result goes final at the window's end or at once if it has passed), recounting (a new count; if the outcome differs, the old result is void and a new one declared with a fresh window) or voiding.

**D5.** Once final, a result is never changed. A mistake found later is a matter for Governance (ending a term) or a new election.

**D6.** Making a result final calls the subject's `apply(unit, ref, result)` in the same unit, with each winner's account, `term_from` and `term_to`. If the subject's module is off, the result is final and `applied` stays false; the console shows "Not applied" with a button to apply when it is back on.
