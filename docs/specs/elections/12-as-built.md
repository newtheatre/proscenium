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
- **Abilities land with their stories.** `register.export`, `ballot.export`, `nomination.view` and `nomination.redact` are declared by the slices that use them, since the conformance check refuses an ability nothing requires.
- **A draft's contest is deleted, not withdrawn,** while it has no nominations; once the notice is out a contest is withdrawn until voting opens.
- **Editing after the notice.** A scheduled election's details can change (logged as `changed`) until nominations open; an election further on refuses with `elections.election.started`. Extending voting (E7) comes with EL-23.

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

- **Supporters wait for EL-13.** A contest that needs proposers or seconders leaves its nominations awaiting support, and nothing yet asks or confirms supporters, so those nominations lapse at close. Contests in the first release should need none until EL-13 lands.
- **Nominating someone else** (EL-12, awaiting acceptance) and **withdrawing** (EL-14) come with their stories.

### Still to come

The live register and casting (EL-07, EL-08), counting and ties (EL-09, EL-10), declaration (EL-11), then the console screens, notices (EL-22) and the first-release stories.
