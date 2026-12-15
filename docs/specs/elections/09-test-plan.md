# 8. Test plan

Twenty-four never-regress cases. Tests use the stack Foundations proved: Vitest in workerd with a local D1 for services and routes, Playwright against the built Worker for journeys, all on CI (CLAUDE.md, tests run on CI only). Time is injected; the lot draw takes an injected random source in tests.

## Secrecy

| Test | Tier | Checks |
| --- | --- | --- |
| No path from ballot to voter | integration | After 50 voters cast, no column, index, foreign key, event, job payload, audit detail or log line contains both a register id or account id and a ballot id or choice |
| Insert order is gone | integration | Ballots read back with no ORDER BY, and by rowid where the engine allows it, do not follow cast order across 200 casts (a rank correlation below a fixed bound); the table is `WITHOUT ROWID` in the schema |
| No times | conformance | `elections_ballots` has no timestamp column; `elections_register` has none that changes on voting |
| Minimum group | integration | Every figure, breakdown, export and screen total answers unsupported or hides below `elections.secrecy.minimum-group`, including turnout by channel and paper batches |
| Receipt shows no choices | route | The receipt check answers contests only; the code appears in no stored column, email, log or idempotency record |
| Nobody can read a vote | registry | No ability in any module's manifest grants a read joining register and ballots; the Owner's session gets the same refusals |

## Casting

| Test | Tier | Checks |
| --- | --- | --- |
| Once only under contention | integration | Twenty concurrent casts by one voter from different sessions produce one register tick and one set of ballots |
| Online then paper | integration | A teller marking an online voter in person is refused with `elections.already-voted`, and the reverse |
| All or nothing | integration | A failure injected after the register update leaves the voter unticked and no ballots |
| Retry is not a second vote | route | The same idempotency key replays the first answer and writes nothing |
| Invalid papers refused whole | unit | Unknown ids, repeats, too many marks, a broken ranking or a motion answer outside yes, no, abstain refuse the paper with fields named |
| Window edges | integration | A paper cast at one second before `voting_closes_at` counts; at the close it is refused, whatever the task has done |

## Counting

| Test | Tier | Checks |
| --- | --- | --- |
| Scottish STV references | unit | Hand-worked fixtures, plus ward elections from the 2022 Scottish local elections whose full ballot data and stage results the councils publish (two wards to be chosen when EL-09 is built), reproduce every stage to five decimal places |
| Plurality, approval, motion | unit | Fixed fixtures including block vote with three seats and each motion threshold at its exact boundary |
| RON | unit | RON elected in a one-seat and a three-seat contest leaves the right seats unfilled and continues for the rest |
| Same ballots, same answer | unit | Every method run twice, and on shuffled input, gives identical stages; the ballot digest is order independent |
| Ties | unit | STV backward tie-break; a remaining tie stops with `tieNeeded`; the recorded lot resumes the count to the same outcome each time |
| Method contract | unit | Any contribution to `elections.method` is pure: the test runs it with the clock, random and database removed |

## Life cycle and others

| Test | Tier | Checks |
| --- | --- | --- |
| Timetable moves on time | integration | With an injected clock, the task moves each state within one run of its time and never early; voting cannot close early |
| Register is live | integration | A membership started during voting can vote; one that lapses before the person votes cannot; eligibility lost between opening the paper and casting refuses the cast; eligible_at_close is written once and equals the entitled count at the close |
| Returning officer conflict | integration | Appointing a nominee or supporter, or nominating the returning officer, is refused |
| Declaration is all at once | route | Before declaration, results routes answer nothing for any contest; officials without `count.view` see no stages |
| Final applies once | integration | Making a result final calls the subject's `apply` once in the same unit; a failure in `apply` leaves the result provisional; with Governance off the result is final and unapplied |
| Merge after both voted | integration | M1 keeps one register row, records the set-aside item and the log figure; undo restores the second row |

## Journeys (Playwright, phone and desktop)

Stand and be accepted; vote on a phone by drag and by keyboard alone; receive and check a receipt; returning officer runs a meeting with in-person papers and a show of hands, resolves a tie and declares. These ride on the cases above and are not counted separately.
