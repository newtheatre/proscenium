# 12. As built

What the build of Elections does, slice by slice, where it differs from parts 1 to 11, and what is still to come. Each section is written with the pull request that lands it.

## Elections, officials, contests and the clock (EL-01 to EL-04)

The module `elections` is switchable and requires nothing; it uses Membership, Governance, Awards, Communications and the public site. All twelve tables of part 2 land in this slice, in one migration, so the slices after it add none. The record types are `elections.election`, `elections.contest` (parent election), `elections.nomination` (parent contest, owned by its nominee) and `elections.result` (parent contest).

**Settings.** All eighteen of part 6, at their proposed defaults. The two reference lists are text lists of `core.requirement` references. An election copies the electorate, receipts and results audience from the settings when it is made, and the challenge window again when its notice is published, so a later change of setting never moves an election already running.

**Facts.** `elections.returning-officer` (a live returning officer or deputy), `elections.official` (any live official), `elections.teller` (a live teller, deputy or returning officer) and `elections.candidate` (a valid nomination). Each is judged against the election of the record in hand (an election, or a contest, nomination or result of one) and, with no record, against any election. All four list their holders. By default the returning officer's fact carries `election.run`, the official's carries `election.view` and `count.view`, and the teller's carries `register.check-in`.

**Routes.**

| Route | Ability | Story |
| --- | --- | --- |
| `GET /api/elections` | `election.view` | EL-02: the console list, newest voting first |
| `POST /api/elections` | `election.manage` | EL-02: a draft with its timetable |
| `GET /api/elections/:id` | `election.view` on the election | The election, its contests, officials, the next stage and what the reader may do |
| `PATCH /api/elections/:id` | `election.manage` | EL-02, E5 |
| `POST /api/elections/:id/contests` | `election.manage` | EL-02: seats for a position named in free text, or a motion |
| `PATCH /api/elections/contests/:id`, `POST /api/elections/contests/:id/withdraw` | `election.manage` | E5 |
| `POST /api/elections/:id/officials`, `POST /api/elections/:id/officials/:official/end` | `election.manage` | EL-03 |
| `POST /api/elections/:id/publish` | `election.run` on the election | EL-04: E1 to E4 |
| `POST /api/elections/:id/cancel` | `election.manage` | Part 3: with a reason; any ballots are deleted in the same unit |
| `GET /api/elections/:id/log` | `election.view` on the election | The election log, newest first |

**The clock.** The task `elections.advance-elections` runs every five minutes. Each election whose time has come gets a unit of its own, and a run that comes late makes every move now due, in order, in that one unit. An election with no nominations goes from scheduled to candidates on the first run. At the close of nominations anything not yet submitted lapses to withdrawn (N6), and voting does not open while a submitted nomination is undecided. Opening voting announces how many are entitled now (R5); closing it logs and announces the turnout so far.

**Merging accounts.** The merge handler `elections.voters` settles both handler columns. Of two live nominations in one contest it keeps the more advanced (valid, then submitted, then awaiting support, then awaiting acceptance, then draft; the older when equal) and withdraws the other (M2). Where both accounts voted in an election not yet final, both register rows and both ballots stay, and the merged-away row is listed as set aside and kept (M1). Each election affected gets an `accounts-merged` log entry counting what happened. Undoing the merge leaves a withdrawn nomination withdrawn and says so (`elections.nomination-withdrawn`); the nominee can stand again while nominations are open.

**Health.** `elections.electorate` warns when the default electorate names a fact of a module that is off, or a fact nobody declares, since nobody can meet it (EL-01).

### Where this differs from parts 1 to 11

- **The register keeps no time at all.** Part 2 gives every table but the ballot box `created_at` and `updated_at`. Because the register is live (question 8), a row is written at the moment someone votes, so either column would date the vote. `elections_register` is declared `timestamps: false` with random ids, and "struck off" is a `removed` flag rather than a `removed_at` time; the reason is in the log.
- **The ballot box is not declared append-only.** The kit's append-only triggers refuse deletes, but the prune and a cancellation delete an election's ballots whole. No route updates a ballot. It is `WITHOUT ROWID` with random ids and no time, as part 2 says.
- **A receipt's hash repeats within one paper.** Rule B6 stores the one receipt's hash on every ballot of the paper, so `receipt_hash` is indexed, not unique.
- **Columns part 2 did not name:** `elections_elections.paper_entry_done_at` (C1's "paper entry finished"), `elections_ballots.spoilt` (a paper entered as spoilt, counted as invalid), and `elections_results.challenges_open` (D4's open challenges, whose words are in the returning officer's inbox).
- **More log codes.** Besides part 2's list the log records `nominations-closed`, `official-appointed`, `official-stood-down`, `changed`, `contest-withdrawn`, `accounts-merged`, `nomination-decided`, `paper-entry-finished`, `tally-recorded`, `challenge-dismissed`, `applied` and `ballots-pruned`. So every change E5 asks for, every decision EL-30 lists and every merge that touches an election is an entry. The codes the later slices use are in this first migration.
- **M1 keeps both register rows.** Reads of the register go through the account scope, so two rows for one person after a merge answer "has voted" and "struck off" correctly without being folded into one. Only a double vote is listed and logged.
- **`election.run` is of normal risk.** A fact's default abilities may not be privileged, and authority to run an election comes only from the returning officer's fact. Appointing one needs `election.manage`, which is privileged.
- **Abilities land with their stories.** `elections.register.export` and `elections.ballot.export` wait for EL-37 and EL-36 (later); `elections.nomination.view` and `elections.nomination.redact` are not declared, since a nominee reads their own nomination as its owner and the returning officer through `elections.election.run`. The conformance check refuses an ability nothing requires.
- **A draft's contest is deleted, not withdrawn,** while it has no nominations; once the notice is out a contest is withdrawn until voting opens.
- **Editing after the notice.** A scheduled election's details can change (logged as `changed`) until nominations open; an election further on refuses with `elections.election.started`. Extending voting (E7) is its own route, below.

## Extending voting (EL-23)

`POST /api/elections/:id/extend` takes `votingClosesAt` and a `reason`, for `elections.election.run` on the election. It refuses with `elections.voting.not-open` unless the election is in voting and its close has not passed (the clock may not have moved it yet), and with `elections.voting.not-later` unless the new close is later than the current one (E7: never shorter). The update is guarded on the close it read, so two extensions at once cannot both land. The log records `voting-extended` with `from` and `to`, the two closing times, by the returning officer; the audit entry carries the new time. A notice, `elections.voting-extended`, goes in the same unit to everyone entitled now, with the new close in the theatre's time zone and the reason. The clock reads the close each run, so nothing needs rescheduling.

Screen 14 shows **Extend voting** to the returning officer while voting is open, as a dialogue with the new close (it starts at the current one) and the reason. The log tab shows the two times as dates.

### Where this differs

- **"Past the meeting" means any extension where there is a meeting.** E2 puts the meeting inside the voting window, so the close is already at or after it; voting there closes at the meeting with paper in the room (tab 9), and an extension of an election with a meeting is refused with `elections.voting.past-meeting`. The action is not offered on such an election.
- **The reason is in the notice only.** The log holds numbers and ids only (0011), and part 2 gives the reason no column, so the log keeps the two times and the reason reaches people in the notice.
- **Part 5's notification types.** `elections.voting-extended` was the first; the rest came with EL-22 (below), and all are declared in `server/notice-types.ts`.

## Nominations (EL-05, EL-06)

**Routes.**

| Route | Who | Story |
| --- | --- | --- |
| `POST /api/elections/contests/:id/nominations` | Signed in, meeting the contest's `candidate_refs` | EL-05: stand, with a ballot name and a manifesto |
| `PATCH /api/elections/nominations/:id` | The nominee | Correct the ballot name or manifesto while nominations are open and it is undecided |
| `POST /api/elections/nominations/:id/decide` | `election.run` on the nomination's election | EL-06: valid, or rejected with a reason |
| `GET /api/elections/:id/nominations` | `election.view` on the election | Screen 14b: every nomination, named; a rejection's reason only to whoever may decide |
| `GET /api/elections/nominations/mine` | Signed in | Screen 11: one's own nominations, their states and any reason |
| `GET /api/elections/:id/candidates` | Public where results are public; otherwise those who meet the electorate, and the console | Screen 2: contests and, from the close of nominations, the valid candidates (N8) |

**Standing.** A nomination is taken only while nominations are open, for a seat contest not withdrawn. Every one of the contest's `candidate_refs` must be met (`whenUnavailable: 'not-met'`), and the source's reason is given when one is not. The returning officer and their deputies cannot stand (E1). One live nomination per person per contest, judged across the account scope, is guarded by the insert itself; with `elections.nominations.one-contest` on, it is one per election. The manifesto is held to `elections.nominations.manifesto-length`, and none is taken when that is 0. A contest that needs no proposers or seconders submits the nomination at once; one that does leaves it awaiting support.

**Deciding.** While nominations are open the returning officer can decide a submitted nomination, and can change a decision either way (N5). Once they close, only a submitted nomination can be decided and decisions stand. Each decision is a `nomination-decided` log entry, counting valid or rejected and naming no one.

**At close (N1).** After lapsing what was not submitted, the clock checks every submitted and valid nominee against the contest's `candidate_refs` again. Anyone who no longer meets them is rejected, with the source's reason; the log counts them as `rejectedAtClose`.

**Who may read an election.** `elections.election.view` sees every election. Otherwise a draft is not found, an election whose results audience is public is open to everyone, and a members' election is found only by someone who meets its electorate now (the live check of R1, with officials' let-ins and strikes-off applied).

### Where this differs


## Nominating someone else and withdrawing (EL-12, EL-14)

**Routes.**

| Route | Who | Story |
| --- | --- | --- |
| `POST /api/elections/contests/:id/nominate` | Signed in, entitled to vote in the election | EL-12 (screen 4): nominate someone else, chosen by name from the electorate, with the name for the ballot paper |
| `POST /api/elections/nominations/:id/answer` | The nominee | EL-12: `answer: 'accept'` or `'decline'` |
| `POST /api/elections/nominations/:id/withdraw` | The nominee | EL-14: withdraw a live nomination |

**Nominating (N3).** Only while nominations are open, for a seat contest not withdrawn, and only by someone the electorate includes now. The nominee is chosen by name from those the electorate includes now (amended 6 December 2026, below), never by address; anyone else is refused `elections.nomination.not-in-electorate` on the field. Nobody nominates themselves (that is Stand for election), and a returning officer cannot be nominated in their own election. The nomination is written awaiting acceptance, with `nominated_by`, under the same one-live-nomination guard as standing (N2), and the nominee is sent `elections.nomination-request` naming who nominated them. Whether the nominee may stand is not judged here, since telling the nominator would say something about the nominee's membership; it is judged when they accept.

**Answering.** Only the nominee, only while it awaits acceptance and nominations are open. Accepting checks who may stand (N1, with the source's reason) and moves it on exactly as standing would: submitted, or awaiting support when the contest needs proposers or seconders. Declining withdraws it, and the nominee can be nominated again. The nominee answers, and withdraws, from Your elections.

**Withdrawing (N7).** The nominee withdraws any live nomination while the election is in nominations, candidates or voting and voting has not closed; after that it is refused (`elections.nomination.too-late`). Before voting opens the name leaves the paper. After, the paper keeps it marked "(withdrawn)", a vote for it stays valid, and the count excludes it before stage 1 so its votes pass on. Such a withdrawal also still counts toward whether a contest was returned unopposed (E6), so a contest never drops off the paper part way through voting. The audit entry records whether the withdrawal came after voting opened; the log has no code for it.

## Proposers and seconders (EL-13)

**Routes.**

| Route | Who | Story |
| --- | --- | --- |
| `POST /api/elections/nominations/:id/supporters` | The nominee | EL-13: ask someone, by their address, to be a `proposer` or `seconder` |
| `GET /api/elections/supporters/:id` | The person asked | Screen 5: who stands, for what, the manifesto, and whether it can still be answered |
| `POST /api/elections/supporters/:id/answer` | The person asked | EL-13: `answer: 'accept'` or `'decline'` |

**Asking (N4).** Only for a nomination awaiting support, while nominations are open, and only for a kind the contest needs. As with nominating, the person is found by a verified address, never by a search. Nobody supports their own nomination; one person is asked once per nomination until they decline; and a nomination may have at most `LIMITS.supporters` requests not declined. The person asked gets `elections.support-request`, which links to screen 5.

**Answering (N4, N5).** Only the person asked, once, while the nomination awaits support and nominations are open. Confirming checks that the electorate includes them now (with the source's reason), that they are not the nominee or the returning officer, and that they support fewer nominations in this contest than `elections.nominations.supports-per-person` (nought is no limit). The confirmation that gives the contest its proposers and seconders submits the nomination in the same unit, guarded on the counts. A nomination still awaiting support at close lapses to withdrawn, as before (N6).

**Screens.** Screen 5 is `/elections/requests/[id]`. Your elections lists the requests waiting for the person, and against each nomination awaiting support an Ask for support dialog and a line of who was asked and how each answered. The officials' Nominations tab shows the same line. The nominee answers their own nomination request on Your elections, not on screen 5.

## Candidate photos (EL-15)

**Routes.**

| Route | Who | Story |
| --- | --- | --- |
| `POST /api/elections/nominations/:id/photo?name=` | The nominee | EL-15: the body is the image's bytes |
| `DELETE /api/elections/nominations/:id/photo` | The nominee | EL-15: remove it |

**Storing.** One photo per nomination in slot `elections.candidate-photo` (PNG, JPEG or WebP, up to `core.files.image-limit`), owned by the nomination. The nominee adds, changes or removes it while nominations are open and the nomination is live; a new photo sets aside the old. The upload is staged through core's `stageUpload`, so core's job checks the kind from the bytes and strips the metadata before it is served at `/files/<id>`.

**Who sees it (N8).** The `core.file-access` contribution `elections.nomination` serves it to the nominee, to whoever holds `elections.election.view` on the election, and to anyone signed in once the nomination is valid and the election has passed nominations. The candidates list (screen 2) carries each candidate's `photo` path for a signed-in viewer and `null` otherwise; Your elections shows the nominee's own with Add, Change and Remove.

### Where this differs

- **Signed in, not public.** The spec has the photo served publicly once valid and nominations have closed. Core serves a file with `record` access only to a signed-in person, and a slot's access is fixed, so a candidate photo is never shown to someone not signed in. The electorate is always signed in to vote, so only visitors miss it.
- **The stand form takes the photo after the nomination.** Screen 3 has an optional photo; it is uploaded once the nomination exists, since an upload belongs to one. A photo that is refused leaves the nomination standing and says so, and the nominee can add one from Your elections.

## Voting (EL-07, EL-08, EL-18, EL-21)

**Routes.**

| Route | Who | Story |
| --- | --- | --- |
| `GET /api/elections/:id/paper` | Signed in, entitled now, not yet voted | Screen 6: every contest decided by ballot, its candidates (shuffled when `elections.ballots.shuffle-candidates` is on), RON where the contest has it, and the choices each takes |
| `POST /api/elections/:id/vote` | Signed in, entitled now, not yet voted | EL-08: the paper, cast once |
| `GET /api/elections/receipt?code=` | Anyone | EL-21: which contests of which election hold the receipt |
| `GET /api/elections/:id` | As before | Now also `turnout` for whoever holds `elections.count.view`: papers cast, and the entitled now (while open) or at close |

**Who may vote (R1, R2).** Judged when the paper opens and again when it is cast: every one of the electorate's requirements met (`whenUnavailable: 'not-met'`), unless an official let the person in or struck them off. Both checks refuse with the source's reason. Voting is open only between the voting times while the election is in voting, so a paper cast after the closing time is refused even before the clock has run.

**Casting (B1 to B4).** The paper is checked whole first: each ballot names a contest on the paper once, and its choices pass the method's check. Known candidates or RON only, with no repeats, at most the seats for plurality, and one of yes, no or abstain for a motion. A paper with any bad ballot is refused, naming each contest. The unit then writes the register tick, guarded across the account scope so a second paper from any device changes nothing (`elections.already-voted`), and one ballot per contest on the paper, blank where skipped. Ballots have random ids and no time. The unit announces nothing, and its audit entry says only that the person voted in the election.

**Receipts (B6).** With receipts on, one code of four groups of four letters and digits is shown once in the reply. Its SHA-256 hash is stored on each ballot of the paper. The check takes the code in any case and with or without dashes, and answers with the election's and contests' titles only.

**At close (R5).** The clock writes `eligible_at_close` once, from the holders of the electorate's facts, plus those let in, less those struck off. It logs it as `eligible-counted`.

### Where this differs

- **Casting is not kit-idempotent (B5).** The kit's idempotency store keeps the request body's hash and the reply, with the account and the time. That would let a short list of possible choices be tested against a voter's hash, and would store the receipt code in the clear. The register guard makes a retry safe instead: it writes nothing and says the person has voted, though the code from a reply that never arrived is lost.
- **The receipt's hash is not unique.** One code covers every contest of a paper (as in the first slice's notes).
- **The paper lists valid candidates,** and anyone who withdrew after voting opened, marked withdrawn (EL-14 below).
- **In person and paper ballots** (B8, EL-27, EL-28) come with their stories.

- **The paper lists valid candidates only** until withdrawal after voting opens (EL-14) puts "Withdrawn" names back on it.
- **In person and paper ballots** (B8, EL-27, EL-28) are in the section on the general meeting below.

## The register (EL-20)

**Routes.**

| Route | Who | Story |
| --- | --- | --- |
| `POST /api/elections/:id/register` | `elections.election.run` | EL-20: let one person in (`change: 'add'`) or strike them off (`change: 'strike'`), with a reason code |
| `GET /api/elections/:id/register` | `elections.count.view` | Screen 14c: how many have been let in and struck off |

**Rules (R3).** The register changes only while the election is open and before voting closes, never for someone who has voted (`elections.register.voted`), and the write is guarded so a paper cast meanwhile wins. Letting in refuses someone the electorate already includes, or who is already let in; striking off refuses someone already struck off. Striking off someone who was let in undoes the letting in, and letting in someone struck off restores them.

**Reasons are codes.** Letting in takes `membership-missed` or `other`; striking off takes `not-entitled`, `duplicate-account` or `other`. The log records `voter-added` or `voter-struck-off` with the official's role and no account; the audit entry names the person and the reason code. No free text is kept, so "other" points to a record kept elsewhere.

**The tab.** Shown once the election leaves draft, to whoever sees the turnout. It shows the entitled (now, or at close), papers cast, and the counts let in and struck off, never a list of who has voted (R4). Officials who run the election get the form while the register can change; the person picker searches the same voters list as the meeting desk.

## The general meeting (EL-27 to EL-29)

**Routes.**

| Route | Ability | Story |
| --- | --- | --- |
| `GET /api/elections/:id/desk` | `register.check-in` on the election | Screen 15's figures: papers cast so far and how many in person, those entitled now (or at close), and each contest with its paper ballots entered or its latest show of hands |
| `GET /api/elections/:id/desk/:account` | `register.check-in` | EL-27: one person's standing, checked live: may vote, voted (online or in person), or not entitled with the source's reason. The read is audited |
| `POST /api/elections/:id/desk/:account` | `register.check-in` | EL-27, B8: marks them voted in person before they are handed a paper |
| `POST /api/elections/contests/:id/papers` | `register.check-in` on the contest's election | EL-28: a batch of paper ballots for one contest |
| `POST /api/elections/:id/paper-entry` | `election.run` | C1: paper entry finished, once voting has closed |
| `POST /api/elections/contests/:id/tally` | `register.check-in` | EL-29: a show of hands on a motion |

**Handing over a paper (B8).** Only while voting is open. The register row is written with the same guard as an online paper (B1), with channel `in-person`, so someone who voted online is refused with `elections.already-voted` and someone who has a paper cannot then vote online. Someone not entitled is refused with the source's reason. Nothing is logged, since a log entry would date a vote; the audit entry names the teller only.

**Entering papers (B8).** By contest, from when voting opens until paper entry is finished. A batch is refused with `elections.paper.too-many` when it would take the contest's paper ballots past the number handed over in person, and with `elections.paper.batch-small` when it is smaller than `elections.secrecy.minimum-group`, or than the papers still to enter where fewer remain. Every paper not marked spoilt must pass the contest's method, or the batch is refused whole with the paper's place in `fields` (`papers.<n>`). A spoilt paper goes in with no choices and counts as invalid. The batch is shuffled and written as one set, after a guarded statement that repeats the handed-over check, so two tellers at once cannot overfill a contest.

**Finishing paper entry (C1).** The returning officer marks it once voting has closed; the log records `paper-entry-finished` with `handedOver`. Counting a contest was already refused until then when anyone voted in person.

**A show of hands (C7).** Recorded on a show-of-hands motion while voting is open or once it has closed, before declaring. Each tally is a new row and a `tally-recorded` log entry with the contest and the three figures, under the recorder's role; declaring takes the latest.

### Where this differs

- **No push for turnout yet.** Part 5's `elections:<id>:turnout` realtime channel needs a room the election's officials can join, which the kit's rooms (an account's own, or a grant) do not give yet. The desk reads its figures again every ten seconds instead, the same pace the channel would keep.
- **A batch may be smaller than the minimum group** when fewer papers than that remain for the contest; otherwise a meeting with fewer in-person voters than the group could never be entered. With no time or order on a ballot, a small last batch is not told apart from the rest in the box.
- **The desk's own person search.** `GET /api/elections/:id/voters?q=` answers core's picker shape under `register.check-in`, since a teller has no `core.account.search`.

**Screen 15, the meeting desk** (`/live/elections/[id]`, from the live menu's **Election desk** tile at `/live/elections`, which lists the elections the person helps run in voting, or closed with paper entry open; and from **Open the meeting desk** on screen 14 for whoever holds `register.check-in` on the election, which `GET /api/elections/:id` now answers as `mayCheckIn`). `PageLive`, with the figures in a `FactStrip` read again every ten seconds:

- **Hand over a paper** (`ElectionsDeskFind`): the person picker, then the person's standing as a badge with the reason when they may not vote, and **Mark voted and hand over a paper** while voting is open.
- **A show of hands** (`ElectionsDeskHands`) for each show-of-hands motion: For, Against and Abstain, with the last tally in the description; recording again corrects it.
- **Paper ballots**: each contest on the paper with how many are entered of those handed over, and **Enter papers** (`ElectionsPaperBatch`), a dialogue that takes one paper at a time with the ballot paper's own controls, or as spoilt, lists the batch with a way to take one out, and puts it in the box in one go.

The count tab (14d) of an election with a meeting shows **Finish paper entry** to the returning officer once voting has closed and until it is done.

**Practice.** The scenario `elections.meeting` (sample set `elections.meeting`, after `core.people`) opens the desk on a practice general meeting in voting, the trainee its teller, five practice people let in by an official (the fifth already voted online), a motion on the paper and one by show of hands. Its tasks tick on a paper handed over in person, a show of hands recorded and a batch of papers entered. The scenario acts with `register.check-in` and `election.view`.

## Counting and ties (EL-09, EL-10)

**The methods.** `elections.method` is a code point with the contract in `server/points/method.ts`: an `id`, a `version`, the ballot kind, `validate` and a pure `count`. Elections contributes its four. The cast route now checks each ballot with its contest's method, so a theatre's own method checks its own ballots.

| Method | Version | As built |
| --- | --- | --- |
| `stv` | `scottish-2007.1` | Votes are kept in hundred-thousandths. The quota is the valid ballots over seats plus one, whole votes, plus one. Each stage transfers the largest surplus or, with none, excludes the lowest. A surplus from the first stage moves every paper; a surplus from a transfer moves the last parcel only, each paper at its value times the surplus over the parcel's value, truncated. What truncation loses is recorded as `lostToFractions`. An excluded candidate's papers all move at the value received, in one stage. The last vacancies are filled once the continuing are no more than the seats left, or when, for one seat, a continuing candidate's votes reach the rest of the continuing plus the surpluses not yet transferred. |
| `plurality`, `approval` | `1` | One stage of marks. The most marked are elected in order, and a tie at the last seat takes one lot per seat. |
| `motion` | `1` | Yes, no and abstain counted. Carried when yes is more than half of yes and no (majority), or at least two thirds or three quarters of it. |

RON is an option like any other. A seat it wins is counted as unfilled, as is a seat the count runs out of candidates for. A candidate who withdrew after voting opened is an option excluded before the first stage (N7).

**Routes.**

| Route | Ability | Story |
| --- | --- | --- |
| `POST /api/elections/contests/:id/count` | `election.run` on the contest's election | EL-09: count, or answer the tie that stops it |
| `POST /api/elections/contests/:id/tie` | `election.run` | EL-10: the lot for the tie the count is waiting on, `how: 'app'` (a cryptographic draw) or `'room'` with `chosen` |
| `GET /api/elections/contests/:id/count` | `count.view` | Screen 15: the latest count, every stage, and the options' ballot names |

**A count.** Allowed once the election is closed. If anyone voted in person, paper entry must be marked finished (C1). Withdrawn contests and shows of hands have no count (C7). The count reads every ballot of the contest, hashes them sorted into `ballot_digest`, and stores the stages and outcome with the method and version. A count that stops for a tie stores nothing. A second count is a recount: a new row whose `recount_of` names the latest one. If a recount of the same ballots, by the same version, gives a different outcome, it throws rather than storing (C4). Each count and each lot is logged with numbers only.

**Ties (C5).** STV first looks back to the earliest stage at which the tied options had different votes. That decides both which surplus goes first (the higher) and who is excluded (the lower). A tie still left stops the count with `tieNeeded: { stage, among, purpose }`. A lot is stored against that stage and set of options, and the count uses it when run again. For an exclusion the lot names the one kept, and a three-way tie takes two lots. For a surplus it names the one transferred first, and for marks the one elected.

### Where this differs

- **The Scottish ward references wait.** The test plan asks for two 2022 Scottish council wards, whose full ballot data the councils publish, to be reproduced stage by stage. The slice ships hand-worked references instead (`tests/unit/counting.test.ts`): the textbook food election, truncation, a last-parcel surplus, the backward tie-break, a lot, RON, and running out of candidates. Adding the two wards' published data as fixtures is a follow-up.
- **A tie draw is keyed by stage and the tied set,** not by count. A recount reaches the same tie at the same stage and reuses the draw, so the outcome holds.
- **Order of simultaneous election.** Two candidates reaching the quota in one stage are recorded in order of votes, then by the earliest stage they differed, then by id. No lot is drawn for the order alone.

## Declaring and final results (EL-11)

**Routes.**

| Route | Who | Story |
| --- | --- | --- |
| `POST /api/elections/:id/declare` | `election.run` on the election | EL-11, D1: every contest's result at once |
| `GET /api/elections/:id/results` | As the election's page: public where results are public, otherwise those who meet the electorate, and the console | Screen 9, from declaration: each contest's result, the elected by ballot name, unfilled seats, turnout and those entitled at close |

**Declaring.** Allowed once the election is closed. Every contest still standing gets a provisional result in the one unit, so none is known early:
- a seat contest without RON and with no more valid candidates than seats is returned unopposed with no count (E6), and the paper leaves it off;
- a show of hands takes its latest tally (C7);
- every other contest takes its latest count, and declaring is refused while one is uncounted.

RON is taken out of the elected and counts as an unfilled seat. The quorum is checked on turnout, a share being of `eligible_at_close` in hundredths of a per cent. An inquorate election leaves every seat unfilled and every motion not carried (C6). The election moves to declared, the log counts contests and turnout, and `elections.election.declared` is announced for the notices (EL-22).

**Final.** The clock makes every provisional result final once the challenge window has passed for all of them and none has a challenge open (D4). The election moves to final, and `elections.election.final` is announced. In the same unit each result whose contest has a subject is applied to it (D6, EL-26, below). The challenges themselves (EL-25) come with their story.

### Where this differs

- **Unopposed returns leave the paper.** E6 says such a contest has no ballot, so the paper (screen 6) leaves it off and nobody casts for it.
- **The quorum share's unit.** `quorum_value` for a share is in hundredths of a per cent (5000 is half), the same scale as `LIMITS.share`.

## Electing to a post (EL-26, D6)

A seat contest may name what it fills, its **subject**, as `subject_ref` (`<kind>:<record id>`). The kinds are the contributions to the code point `elections.subject` (contract in `server/points/subject.ts`), and only those of modules that are on are offered. Governance contributes `governance.post` (GV-18).

- **Picking one.** The contest form's **What it elects to** lists every subject on offer (`GET /api/elections/subjects?q=`, for `elections.election.manage`), grouped by kind, with "A position named in words" for none. Choosing one hides Seats: the subject's seats are used. The contest's candidate rules default to the subject's when the contest gives none. A motion, or a subject nobody offers now, is refused with `elections.contest.subject`.
- **Declaring tries it.** Declaring runs each subject's `apply` in a unit that is never committed, so a clash (a seat the winner cannot take) refuses the declaration with the subject's own words, naming both people. The election stays closed until it is put right.
- **Final applies it.** The unit that makes the results final also applies each quorate result with a subject: the subject's statements, `applied = 1` guarded on `state = 'final' AND applied = 0`, an `applied` log entry and an audit entry on `elections.result`. Each result is tried first in a scratch unit; one whose subject refuses, or whose module is off, is made final and left unapplied rather than holding the others back.
- **Applying later.** The results tab shows "Terms started in {post}" or "Not applied" under a final result with a subject, and the returning officer (`elections.election.run`) has **Start the terms**, `POST /api/elections/results/:id/apply`. It refuses a result that is not final, already applied or inquorate (`elections.result.applied`), and one whose subject's module is still off (`elections.result.no-subject`).
- **Who records it.** The terms are recorded by the returning officer in office (`elections.result.no-officer` if there is none) or, applied later, by whoever applies.

### Where this differs

- **A code point, not a data point.** `elections.subject` is declared `point({ kind: 'code', contract: 'subject' })`; a contribution's default export is the subject object and its id is the kind. There is no `defineElectionSubject`.
- **The result carries `by`.** Part 5's `result` gains `by`, the account the subject records the change under, since Governance's terms need a person who recorded them.
- **Declaration checks, final applies.** D6 places `apply` at final only; trying it at declaration as well is what lets a clash refuse while it can still be put right.

## Erasure and the prune (EL-31, EL-32)

**Erasure.** The data-class registry does the work part 2 describes: account columns keep their account, which erasure anonymises, so register, official, nominee and supporter rows stay and counts, turnout and results stay true; a nominee's ballot name becomes the placeholder and the manifesto and any rejection reason are blanked. Elections adds:

- **A hold, `elections.on-register`** (`core.erasure-hold`), while the person has a register row in an election in voting, closed or declared, so turnout cannot change under a count. The erasure runs once the election is final or cancelled.
- **Photos go at once,** through the erasure handler `elections.photos`: a candidate photo is the person's likeness, so it is deleted with no restore period, whatever the nomination's state.
- **"Former candidate".** A result's elected entry carries `former: true` when the nominee's account has been erased, and screen 9 shows "Former candidate" in place of the placeholder.

**The prune.** The task `elections.prune-elections` runs daily at 04:20. For each final election, counted from the latest `final_at` of its results:

- after `elections.retention.ballots`, its ballots are deleted, logged as `ballots-pruned` with how many;
- after `elections.retention.register`, each register row's account is replaced by a random id that names no account, and `added_by` is cleared, so the rows still count but no longer say who voted;
- after `elections.retention.manifestos`, the manifestos and photos of nominees not elected in a final result are cleared (every photo, a turned-down one too, is discarded through core's `discardFiles`, its bytes removed by core's next files sweep).

Each election is pruned in a unit of its own with an audit entry naming what went; a part already done is not done again.

### Where this differs

- **Only the ballots are logged.** The log's codes are fixed by its check constraint, and part 2 names `ballots-pruned` only; unlinking the register and clearing manifestos are in core's audit.
- **Unlinking, not anonymising, the register.** The register is unique on election and account, so its rows cannot all move to the one anonymous account; each gets an id of its own that no account has.

## Screens (the gate)

The gate's screens use the kit's page types, and every refusal a voter or candidate meets is worded from the catalogue (`elections.refusals.*`), so "You aren't on the register for this election." is followed by the source's own reason, and "You've already voted in this election." replaces the server's code.

| # | Screen | Page | As built |
| --- | --- | --- | --- |
| 12 | Elections | `/console/elections` | Title, state, voting window and, for whoever may see a count, turnout (the column is left out when nothing in it could be shown); final and cancelled elections below a divider; New election for managers. In the console's Governance group, beside Committee and Meetings |
| 13 | New election | `/console/elections/new`, and `/console/elections/[id]/edit` | One form (`PageForm`): title, notice, who may vote (EL-19, below), the four timetable times in the theatre's zone, and the quorum. A share is typed as a percentage. It saves a draft and opens it |
| 14 | Election overview | `/console/elections/[id]` | `PageRecord`: the timetable as a timeline beside the tabs (below them on a phone, so the work comes first) with what happens next, Publish the notice and Extend voting for the returning officer, Change details and Cancel the election (with a reason) for managers |
| 14a | Contests tab | as 14 | Add, change and withdraw (a draft's are deleted) a seat contest or a motion |
| 14b | Nominations tab | as 14 | Grouped by seat contest; Valid, and Reject with the reason inline |
| 14d | Count tab | as 14 | Run the count or Recount per contest, the stage table, the tie panel (Draw lots in the app, Record a lot drawn in the room), and Declare once every contest that needs a count has one. Unopposed contests and shows of hands are said to need none |
| 14e | Results tab | as 14 | What was declared, as screen 9 shows it |
| 14f | Log tab | as 14 | The log as a timeline, newest first, numbers and roles only |
| 14 | Officials tab | as 14 | Appoint by account search with a role; stand down |
| 2 | An election | `/elections/[id]` | Notice, timetable, contests, and candidates with manifestos from the close of nominations; Vote, Stand and Results as the state allows. While nominations are open each seat contest has Stand and Nominate someone, which open screens 3 and 4 with that contest chosen (`?contest=`). Someone signed out who may not read it is asked to sign in and comes back, rather than told there is no such election |
| 3 | Stand for election | `/elections/[id]/stand` | Contest, ballot name, and a manifesto with a live count against `elections.nominations.manifesto-length`, hidden when it is 0 |
| 4 | Nominate someone | `/elections/[id]/nominate` | Contest, the nominee chosen by name from the electorate, and the name for the ballot paper (starting as the chosen person's name); linked from the election page beside Stand for election |
| 5 | Answer a request | `/elections/requests/[id]` | Who stands, for which contest, the manifesto, and Propose them (or Second them) or Decline while it can be answered |
| 6 | Ballot paper | `/elections/[id]/vote` | One contest per step below 1024 pixels (each step starting at the top of the screen) and all on one page above, with a side panel; each seat contest has Read the manifestos folded above its choices; the way back names the election; then the review ("Cast my vote"). STV takes an order (`SortableList`, with arrow keys on the handle and Move up and Move down in the row's menu); plurality and approval take ticks; a motion takes yes, no or abstain. Every contest can be left blank |
| 7 | Voted | as 6 | The receipt code, once, with Copy |
| 8 | Check a receipt | `/elections/receipt` | A code in, the election's and contests' titles out |
| 9 | Results | `/elections/[id]/results` | Per contest: elected, unfilled seats, carried or not, quorate; turnout and those entitled at close. The way back names the election; someone signed out who may not read them is asked to sign in |
| 15 | Meeting desk | `/live/elections/[id]`, and `/live/elections` | As the section on the general meeting says |
| 11 | Your elections | `/account/elections` | The person's nominations and their states, with any reason for a rejection. The account entry shows only to someone with a nomination (`core.count` `elections.mine`) |

**Route changes.** `GET /api/elections` now also answers `mayManage`, and each election's `turnout` (`{ voted, entitled }`, entitled only once counted at close) for whoever holds `elections.count.view` on it, or `null`. The routes' input schemas moved to `server/input.ts`, which imports no server code, so the forms check with the same schemas; no shape changed.

### Where this differs

- **Voted is not its own address.** The receipt code is shown once, so the voted state is drawn on the ballot paper's page after casting rather than at `/elections/[id]/voted`, where a reload or the browser's history would lose or keep it.
- **Already voted does not say the channel.** The paper route refuses with `elections.already-voted` and no channel, so the words stop at "You've already voted in this election." until in-person voting (EL-27) adds one.
- **My elections** lists nominations, and since EL-34 (below) what is open to the person and where they have voted.

### Still to come

The four-step wizard for screen 13 (electorate and register mode, contests and officials as steps), making a result final by hand on the results tab, the elections index (screen 1), nominating someone else and answering a request (screens 4 and 5), the count stages page (screen 10), and reordering contests by drag and drop. Notices came with EL-22 and challenges with EL-25 (below).

## Notices at each stage (EL-22)

Elections declares its notices as `core.notification-type` contributions (`server/notice-types.ts`), all transactional, to members by email and inbox, linking to the election (the results notice to its results page).

| Notice | Type | Sent when | To |
| --- | --- | --- | --- |
| Notice of election | `elections.notice` | The notice is published | Those entitled to vote now |
| Nominations open | `elections.nominations-open` | Nominations open | Those entitled to vote now |
| Nomination request | `elections.nomination-request` | Someone nominates a member (EL-12) | The nominee |
| Support request | `elections.support-request` | A nominee asks someone to propose or second them (EL-13) | The person asked |
| Nomination valid | `elections.nomination-valid` | The returning officer accepts a nomination | The nominee |
| Nomination not accepted | `elections.nomination-rejected` | The returning officer rejects one, with the reason | The nominee |
| Voting open | `elections.voting-open` | Voting opens | Those entitled to vote now |
| Reminder | `elections.voting-reminder` | `elections.reminders.before-close` before voting closes | Those entitled now who have not voted |
| Voted | `elections.cast` | A paper is cast online | The voter; no choices and no receipt code |
| Results | `elections.results-declared` | Results are declared | Those entitled now and every nominee whose nomination was decided |
| Voting extended | `elections.voting-extended` | The returning officer extends voting, with the reason | Those entitled to vote now, in the same unit |
| Cancelled | `elections.cancelled` | An election whose notice was published is cancelled, with the reason | As results |

A notice to many people goes through the job `elections.send-notices` (bulk lane), one page of 100 at a time, with the list worked out when each page runs, so nobody sees who has not voted. Each notice carries a dedupe key of the notice and the election, so a retried page tells nobody twice. A page whose election has moved past the stage the notice is about sends nothing. The reminder is queued as voting opens to run when it is due, waits again when voting has been extended, and is not sent when it would fall before voting opens or the setting is 0.

### Where this differs

- **A decision is two types.** Notice wording has no conditions, so the spec's `elections.nomination-decided` is `elections.nomination-valid` and `elections.nomination-rejected`.
- **Requests are named for what they ask.** The spec's `elections.nomination-accept` and `elections.support-requested` are `elections.nomination-request` and `elections.support-request`.
- **Answers send no notice.** The spec names none for a nominee accepting or declining, a supporter confirming or declining, or a challenge being answered; each shows where the person who asked follows it (Your elections, or the results page).
- **A paper handed over at a meeting sends no confirmation.** The person is in the room; only an online paper does.

## My elections and home cards (EL-34)

- **The route.** `GET /api/elections/me` (signed in) answers `open` and `voted`:
  - `open` holds the elections taking nominations or votes that the person is entitled to vote in, each with its next close and whether they have voted.
  - `voted` holds the elections they have voted in, newest first, with how their paper came (online or in person).
  - Neither ever says how they voted. Every read goes through the account's scope.
- **Screen 11** (`/account/elections`) shows its lists under headings, what waits on the person first:
  - "Asked to support", each request a row that opens it (screen 5) to be answered, with no button of its own beside it (Matt, 6 December 2026);
  - "Your nominations", each named by its contest, with Accept and Decline while it awaits acceptance;
  - "Open to you", with Vote or Stand;
  - "Where you have voted".
- **The account entry** shows while the person has stood, voted, or has an election open to them. The count `elections.mine` adds the three.
- **Home cards.** Each card is absent while its count is nought:
  - Members' home: `elections.vote` ("You can vote in …", with Vote), on the count `elections.open-for-me` (elections in voting that the person may vote in and has not).
  - Members' home: `elections.answers` ("A nomination waits for your answer", with Answer to screen 11), on `elections.answers-waiting`. It counts the person's nominations awaiting acceptance and their requests to propose or second, while the election takes nominations.
  - Console: `elections.nominations` ("Nominations to decide"), on `elections.nominations-waiting`. It counts submitted nominations in elections where the person is the returning officer or deputy.
  - Console: `elections.ties` ("waits for a lot to break a tie"), on `elections.ties-waiting`. It counts contests whose count stopped at a tie, in closed or declared elections the person runs. A count that stops at a tie sets the contest's `tie_waiting_at` (migration `elections-tie-waiting`), audited on the contest; the next count stored clears it, so the card stays until the lot is drawn and the contest counted again.
  - Console: `elections.declare` ("waiting for their results"), on `elections.ready-to-declare`. It counts closed elections where the person is the returning officer or deputy.

### Where this differs

- **No "Hold a by-election" card.** By-elections are EL-35, which is Later; the card needs a listener for `governance.post.vacant`.
- **The open list is the person's electorate only.** Whether they may stand in a contest is checked on the Stand page, as before.

## Challenges (EL-25)

**Who and when (D3).** While a result is provisional and its window (`challenge_for_seconds` from declaration) is open, someone who voted in the election, or a valid candidate in it, may challenge it: `POST /api/elections/results/:id/challenge` with `text`. The result's `challenges_open` goes up by one, guarded on the window. The returning officers are told by `elections.challenged` (inbox and email), with the challenger's name and words. The log keeps `challenged` with the number open, and the audit entry has the challenger as its subject, never the words. The results route answers `mayChallenge`, and each result its `challengesOpen` and, while provisional, `challengeUntil`. The public results page shows "Challenge this result" while both allow it.

**Answers (D4).** `POST /api/elections/results/:id/answer` with `answer` and a `reason` (needed for a recount or setting aside), for `elections.election.run`. A changed number of open challenges refuses with `elections.challenge.changed`, so the officer sees every challenge they answer.
- **Dismiss** clears the open challenges and logs `challenge-dismissed`; the task makes the result final once the window has also passed.
- **Recount** counts the contest again. The count is allowed after declaration only for a challenged result, or one set aside with nothing in its place. If the outcome is the same, the challenges are answered and the result stands. If it differs, the result is set aside with the reason and the new one is declared in the same unit, with a fresh window. A tie the recount meets is drawn as before, then the officer recounts again.
- **Set aside** makes the result void with the reason, which shows beside it; the log keeps `voided`. A result set aside with nothing in its place holds the election declared for a fresh challenge window from the moment it was set aside (`void_at`), so the task cannot make it final before a recount can come (E2, lane C's review, ruled 1 December 2026). A recount in that time declares the contest again; otherwise the election goes final without it when the fresh window ends, and a new election is the remedy. The hold is bounded, rather than lasting until a recount, because where the remedy is a new election a recount would never come, and the election's other results would then stay provisional, and their terms unapplied, for good.

On the results tab (14e) the officer sees each result's open challenges with "Answer the challenge", and "Recount" on a result set aside with nothing in its place.

### Where this differs

- **One answer covers every open challenge on a result.** There is no table of challenges (the words live only in the officer's inbox), so dismissing answers them all, and the challengers are not told the answer by the app.
- **Dismissing does not make the result final at once** when the window has passed; the five-minute task does, at its next run.
- **A result declared again by a recount sends no new notice.** The results notice goes once per election (EL-22).

## Turnout for Reports (EL-33)

Elections adds three figures to Reports (`core.measure`), each broken down by election (the `elections.election` key), by month or by committee year, or as one total:

| Figure | Id | What it counts |
| --- | --- | --- |
| Papers cast | `elections.ballots-cast` | Those on the register marked voted, online and in person |
| Entitled to vote | `elections.eligible-voters` | Those entitled: the count taken at the close once voting has closed, and the live register while it is open |
| Turnout | `elections.turnout` | Papers cast as a share of those entitled |

An election counts in the period its voting closes in, from voting onwards; drafts, cancelled and voided elections are left out. Only whoever may see elections (`elections.election.view`) can read the figures.

**The minimum group.** If any election in the answer has fewer voters than `elections.secrecy.minimum-group`, the whole answer is unsupported rather than that row alone, because the total and the other rows would give the small group away by subtraction.

### Where this differs

- **Committee year needs the year end.** The `committee-year` key is the first day of the committee year the voting closed in (`committeeYearKey` from the kit, from `core.organisation.year-end`). While the theatre has not set its year end, a question by committee year answers unsupported. Month and election stay on offer as well.
- **No scope.** The figures are the whole theatre's; a scoped question answers unsupported.

## Privacy notice lines, 1 December 2026

Elections contributes three lines to `core.privacy-record` (part 5): the register (whether a person voted and by which channel, never what they voted for; kept for `elections.retention.register`), nominations and their supporters, statements and photos (kept for `elections.retention.manifestos`, those elected staying as the theatre's history), and ballots, which name nobody (kept for `elections.retention.ballots`). The three retention settings are now public and quotable, so the notice shows their live values. `tests/integration/erasure.test.ts` reads the lines from the notice's table.

## Who may vote (EL-19, E4), 1 December 2026

- **The form.** Screen 13 has a part "Who may vote", whose requirements start from `elections.defaults.electorate` for a new election and from the election's own for one being changed. A person must meet every one. It can change while the details can (E5).
- **What is offered.** `GET /api/elections/electorate-options` (`elections.election.manage`, with `?id=` for an election's stored references) offers the facts whose holders can be counted, of modules switched on and not about one record, with the default. Nothing else is offered: an electorate takes countable facts only (E1, lane C's review, ruled 1 December 2026), because a task has no person to check any other requirement against, so the count of those entitled (the notices, turnout, the quorum share and `eligible_at_close`) would include people who cannot vote. A stored reference of another kind is still shown, so it can be taken out. Seat booking schemes (`core.access-scheme`) are left out, since they are about tickets.
- **Publishing** checks E4: every reference resolves (`elections.election.electorate-unknown`), and every one is a fact whose holders can be counted (`elections.election.electorate-uncountable`, listing those that are not), named on the field. A draft may hold any reference until then.
- **The kit.** `PageForm` gained a `requirements` field kind for this, drawn with `FieldRequirements`.

`tests/integration/timetable.test.ts` ("who may vote") covers the options and the publishing checks.

## Names and stories checked against the build, 1 December 2026

From the documentation correctness pass; parts 3, 5 and 6 were corrected to match.

- **Events.** Results are announced per election, `elections.election.declared` and `elections.election.final`, each with `electionId` only. There is no `elections.nomination.decided` (the log records `nomination-decided` and the notices are `elections.nomination-valid` and `elections.nomination-rejected`) and no `elections.result.voided`. Elections listens for nothing: the by-election card that would hear `governance.post.vacant` is EL-35, later.
- **Jobs.** Only `elections.send-notices`. Those entitled at close are counted in the clock's unit that closes voting, which writes `eligible_at_close` (no `elections.count-entitled`), and a count runs in the request from the Count tab (no `elections.count-contest`).
- **Tasks.** Pruning is `elections.prune-elections`, one election per unit (no `elections.prune-ballots`).
- **Realtime.** No `core.realtime` channel for turnout; see "No push for turnout yet" above.
- **EL-24 (quorum)** is built: `quorate` in `server/results.ts` checks turnout against a count or a share of `eligible_at_close`, and an inquorate election leaves seats unfilled and motions not carried (part 4, C6; "Declaring and final results" above), and a quorum is set on the election form.

## UI/UX pass 3 proposals, 6 December 2026

- **Nominating by name (N3 amended).** Nominate someone chooses the nominee with a person picker
  rather than their email address. `GET /api/elections/:id/nominees?q=` (signed in, at least three
  letters) answers `{ people: [{ id, label, name }] }`: people found by name whom the election's
  electorate includes now (facts and register, as turnout counts them), never the asker or a disabled
  account, and never an address or how long they have been a member. The search keeps to the
  electorate before its twenty are taken (`electorateNow`, `searchAccounts` with `among`), and it
  searches names only (`byAddress: false`): an address typed in full finds nobody, so the picker
  cannot turn an address into a name. Only a member of the electorate
  may search, while nominations are open (`elections.not-entitled`, `elections.nomination.closed`).
  This shows a member who else may vote, which Matt accepted for the electorate only.
  `POST /api/elections/contests/:id/nominate` takes `{ accountId, ballotName }`; someone the
  electorate does not include is refused `elections.nomination.not-in-electorate` on the field. The
  older `{ email, ballotName }` was removed on 9 December 2026, since no caller sent it and it
  skipped the electorate test, so nominating has one rule and no address lookup. The ballot name
  starts as the chosen person's name.
- **Motion results with figures.** Each declared result carries `figures`: for a motion, its votes
  for, against and abstaining, from the first stage of its count or, for a show of hands, the latest
  tally; null for a seat contest. The results show them with the turnout under the motion's outcome.
