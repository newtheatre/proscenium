# 2. Data model

Elections owns twelve tables, all prefixed `elections_`, written in Foundations' layout. Every table has `created_at` and, unless append-only, `updated_at` (internal, kept on erasure, left out of the lists), **except `elections_ballots`, which has neither** (rule B3). Money appears nowhere.

## Id prefixes

Checked against the prefixes declared on `next` on 23 November 2026 (none begins `el`). To be entered in Foundations' part 4 index by the Integration thread.

| Prefix | Table | Holds | Ids |
| --- | --- | --- | --- |
| `ele` | `elections_elections` | An election and its timetable | time-sorted |
| `elo` | `elections_officials` | A returning officer, deputy, scrutineer or teller of one election | time-sorted |
| `elc` | `elections_contests` | One question on the ballot paper | time-sorted |
| `elm` | `elections_nominations` | A nomination, which becomes a candidate when valid | time-sorted |
| `els` | `elections_supporters` | A proposer or seconder of a nomination | time-sorted |
| `elv` | `elections_register` | One entitled voter in one election | **random** |
| `elb` | `elections_ballots` | One voter's choices in one contest | **random** |
| `elk` | `elections_counts` | One run of a count | time-sorted |
| `elt` | `elections_tie_draws` | One tie resolved by lot | time-sorted |
| `elr` | `elections_results` | A contest's declared outcome | time-sorted |
| `elh` | `elections_tallies` | A total entered for a show of hands | time-sorted |
| `ell` | `elections_log` | One entry in the election log | time-sorted |

## How the ballot box stays secret

The register says *who* voted; the ballot box says *what* was voted. Nothing joins them, and nothing about either lets one be lined up against the other.

| Leak | How it is closed |
| --- | --- |
| A foreign key from ballot to voter | None exists. A ballot carries only its contest and election |
| Time-sorted ids | Register and ballot ids are random (`random: true`) |
| Timestamps | A ballot has no `created_at`. A register row records *that* someone voted and the channel, never when |
| Physical order of rows | `elections_ballots` is declared `WITHOUT ROWID` with its random id as the primary key, so SQLite stores ballots in random order, not insert order |
| Small numbers | No screen, export or figure shows a breakdown with fewer than `elections.secrecy.minimum-group` ballots (5); turnout by channel is shown only past it |
| Logs, audit, events | The cast route writes no audit detail and announces no event naming the voter's choices; logs carry the election id only |
| The receipt | Stored only as a hash on the ballot; it proves a ballot is in the box and reveals none of its choices |

What this cannot close: someone with access to the Cloudflare account who restores D1 to the moments before and after one vote can compare the two. Tab 9, question 3 asks Matt to accept that boundary.

## Elections and officials

**`elections_elections`**: realm members; subject none; not append-only; no retention (an election's record is the theatre's history).

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep | `ele_` |
| `title` | text | not null, at most 120 | public | keep | "Committee elections 2027" |
| `notice` | text | at most 5,000, Markdown | public | keep | The notice of election shown on its page |
| `state` | text | not null; one of draft, scheduled, nominations, candidates, voting, closed, declared, final, cancelled | internal | keep | Tab 3 |
| `electorate_refs` | JSON | not null, at least one reference | internal | keep | `core.requirement` references; default from `elections.defaults.electorate` |
| `notice_at` | timestamp | nullable | internal | keep | When the notice is published |
| `nominations_open_at` | timestamp | nullable | internal | keep | Null when the election has only motions |
| `nominations_close_at` | timestamp | nullable; after open | internal | keep |  |
| `voting_opens_at` | timestamp | not null; at or after `nominations_close_at` | internal | keep |  |
| `voting_closes_at` | timestamp | not null; after opening by at least `elections.voting.shortest` | internal | keep |  |
| `meeting_at` | timestamp | nullable; within the voting window | internal | keep | A general meeting where paper ballots are taken |
| `meeting_venue_id` | ref `core_venues` | nullable | internal | keep |  |
| `quorum_kind` | text | not null; none, count or share | internal | keep |  |
| `quorum_value` | integer | required unless none; a count, or a share in hundredths of a per cent | internal | keep |  |
| `receipts` | boolean | not null | internal | keep | From `elections.ballots.receipts` |
| `results_audience` | text | not null; members or public | internal | keep | From `elections.results.audience` |
| `challenge_for_seconds` | integer | not null | internal | keep | Copied from `elections.results.challenge-for` when the election is scheduled, so a later change of setting never moves a running election |
| `cancelled_reason` | text | at most 500 | internal | keep | Shown on the public page |
| `created_by` | account | not null | internal | keep (alias) | Actor |
| `eligible_at_close` | integer | nullable; written once when voting closes | internal | keep | How many accounts met the electorate at the close, counted from the holders of its facts plus officials' additions, less those struck off. The base for turnout and a quorum share (rule R5) |

**`elections_officials`**: realm members; subject account (`account_id`); not append-only; rows ended, never deleted.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep | `elo_` |
| `election_id` | ref `elections_elections` | not null | internal | keep |  |
| `account_id` | account | not null; at most one live returning officer per election | personal | anonymise | onMerge alias. Confers the facts in tab 6 |
| `role` | text | not null; returning-officer, deputy, scrutineer or teller | internal | keep |  |
| `appointed_by` | account | not null | internal | keep (alias) |  |
| `ended_at` | timestamp | nullable | internal | keep | An official stood down |

## Contests, nominations and supporters

**`elections_contests`**: realm members; subject none. It also holds speaking_minutes (integer, optional): the time each candidate speaks at the meeting, shown on the candidates page and in the running order, never enforced.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep | `elc_` |
| `election_id` | ref `elections_elections` | not null | internal | keep |  |
| `kind` | text | not null; seats or motion | internal | keep |  |
| `title` | text | not null, at most 120 | public | keep | "President", or the motion's short title |
| `subject_ref` | text | nullable; `<kind>:<id>` from `elections.subject` | internal | keep | Opaque. Null for a free-text position or a motion |
| `motion_text` | text | required when kind is motion, at most 5,000 | public | keep |  |
| `seats` | integer | not null, 1 to 50; 1 for a motion | internal | keep | Defaults from the subject's `seats(ref)` |
| `method` | text | not null; an id contributed to `elections.method` | internal | keep | stv, plurality, approval, motion |
| `threshold` | text | motion only; majority, two-thirds or three-quarters | internal | keep | Of votes cast for and against; abstentions are not counted |
| `voting` | text | not null; ballot or show-of-hands | internal | keep | Show of hands is never secret and is allowed only for motions |
| `include_ron` | boolean | not null | internal | keep | Seat contests only |
| `candidate_refs` | JSON | not null | internal | keep | `core.requirement` references a candidate must meet; from the subject or the setting |
| `proposers_needed` | integer | 0 to 10 | internal | keep |  |
| `seconders_needed` | integer | 0 to 10 | internal | keep |  |
| `term_from` | date | nullable | internal | keep | Passed to apply; defaults from `Governance's nextTerm` |
| `term_to` | date | nullable | internal | keep | Null lets the subject's own term rule decide |
| `sort_order` | integer | not null | internal | keep |  |
| `withdrawn_at` | timestamp | nullable | internal | keep | A contest taken off the paper before voting opens |

**`elections_nominations`**: realm members; subject account (`account_id`); no redaction ability (see the as-built note); retention `elections.retention.manifestos` for nominations that did not win.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep | `elm_` |
| `contest_id` | ref `elections_contests` | not null | internal | keep |  |
| `account_id` | account | not null; one live nomination per account per contest, in the account scope | personal | anonymise | onMerge handler (rule M2) |
| `ballot_name` | text | not null, at most 80 | public | anonymise | The name printed on the ballot; "Former candidate" after erasure |
| `manifesto` | text | at most `elections.nominations.manifesto-length` | freeText | redact |  |
| `nominated_by` | account | nullable | internal | keep (alias) | Set when someone nominated another person |
| `state` | text | not null; draft, awaiting-acceptance, awaiting-support, submitted, valid, rejected, withdrawn | internal | keep | Tab 3 |
| `decided_by` | account | nullable | internal | keep (alias) | The returning officer or deputy |
| `rejection_reason` | text | required when rejected, at most 500 | freeText | redact | Shown to the nominee only |
| `submitted_at` | timestamp | nullable | internal | keep |  |
| `withdrawn_at` | timestamp | nullable | internal | keep |  |

The photo is a file in slot `elections.candidate-photo` (access public once the nomination is valid and nominations have closed; owner the nomination).

**`elections_supporters`**: realm members; subject account (`account_id`); onErasure keep-row.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep | `els_` |
| `nomination_id` | ref `elections_nominations` | not null | internal | keep |  |
| `account_id` | account | not null; once per nomination in the account scope; not the nominee | personal | anonymise | onMerge alias |
| `kind` | text | not null; proposer or seconder | internal | keep |  |
| `state` | text | not null; requested, confirmed, declined | internal | keep |  |
| `answered_at` | timestamp | nullable | internal | keep |  |

## Register and ballot box

**`elections_register`**: realm members; subject account (`account_id`); random ids; retention `elections.retention.register`, counted from the election's final time by the module's own task.

The register is live (Matt, 24 November 2026, question 8): there is no list built in advance. A row is written when an entitled person casts their paper or is checked in at the meeting, or when an official adds or strikes someone off. Eligibility is judged at that moment.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key, random | internal | keep | `elv_` |
| `election_id` | ref `elections_elections` | not null; unique with `account_id` | internal | keep |  |
| `account_id` | account | not null | personal | anonymise | onMerge handler (rule M1). Anonymised, not deleted, so turnout stays true |
| `voted` | boolean | not null, default false | internal | keep | Set once, in the cast unit, by a conditional write |
| `channel` | text | null until voted; online or in-person | internal | keep | Never a time (rule B3) |
| `added_by` | account | nullable | internal | keep (alias) | Null when the voter's own cast or a teller's check-in wrote the row; the official's id when added by hand, with a reason in the log |
| `removed_at` | timestamp | nullable | internal | keep | Struck off before voting, with a reason in the log. A row that has voted cannot be struck off |

**`elections_ballots`**: realm members; **subject none**; **append-only**; random ids; **`WITHOUT ROWID`**, primary key `id`; no `created_at`; deleted whole by the module's task `elections.prune-elections` once `elections.retention.ballots` has passed after the election is final.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key, random | internal | keep | `elb_` |
| `election_id` | ref `elections_elections` | not null | internal | keep |  |
| `contest_id` | ref `elections_contests` | not null | internal | keep |  |
| `choices` | JSON | not null; checked against the method's `validate` | internal | keep | Ranked or marked nomination ids and `ron`; `yes`, `no` or `abstain`; an empty list is a blank ballot |
| `source` | text | not null; online or paper | internal | keep | Shown only in totals of at least the minimum group |
| `receipt_hash` | text | nullable, unique | internal | keep | Hash of the receipt code. Null for paper ballots and when receipts are off |

Every voter's paper writes one ballot per contest on it, blank where they skipped, so the number of ballots in each contest equals the number who voted and a skipped contest reveals nothing.

## Counts, ties, results, tallies and the log

**`elections_counts`**: realm members; subject none; append-only.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep | `elk_` |
| `contest_id` | ref `elections_contests` | not null | internal | keep |  |
| `method` | text | not null | internal | keep | With `method_version`, so a recount years later uses the same rules |
| `method_version` | text | not null | internal | keep |  |
| `ballot_digest` | text | not null | internal | keep | A hash over the sorted ballots counted. Two counts with the same digest must agree (rule C4) |
| `ballots` | integer | not null | internal | keep |  |
| `blank` | integer | not null | internal | keep |  |
| `invalid` | integer | not null | internal | keep | Paper ballots entered as spoilt |
| `quota` | integer | nullable | internal | keep | STV only, in hundred-thousandths of a vote |
| `stages` | JSON | not null | internal | keep | Every stage: each option's votes, transfers, who was elected or excluded and why |
| `outcome` | JSON | not null | internal | keep | Elected nomination ids in order, RON if elected, unfilled seats; motion carried or lost |
| `run_by` | account | not null | internal | keep (alias) |  |
| `recount_of` | ref `elections_counts` | nullable | internal | keep | The count this one repeats; the earlier count is never changed |

A recount is always a new row; the latest count for a contest is the one no later row names in `recount_of`.

**`elections_tie_draws`**: realm members; subject none; append-only.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep | `elt_` |
| `contest_id` | ref `elections_contests` | not null | internal | keep |  |
| `stage` | integer | not null | internal | keep | The stage of the count at which the tie arose |
| `among` | JSON | not null, at least two options | internal | keep |  |
| `chosen` | text | not null; one of `among` | internal | keep | The option the lot favours (elected, or kept when excluding) |
| `how` | text | not null; app or room | internal | keep | App draws with a cryptographic random number; room records a lot drawn in front of witnesses |
| `recorded_by` | account | not null | internal | keep (alias) |  |

**`elections_results`**: realm members; subject none; not append-only (state moves forward only).

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep | `elr_` |
| `contest_id` | ref `elections_contests` | not null; one live result per contest | internal | keep |  |
| `count_id` | ref `elections_counts` | nullable | internal | keep | Null for a show of hands or an uncontested return |
| `state` | text | not null; provisional, final, void | internal | keep |  |
| `elected` | JSON | not null | internal | keep | Nomination ids in order of election |
| `unfilled` | integer | not null | internal | keep | Seats left empty: too few candidates, RON elected, or no quorum |
| `carried` | boolean | motion only | internal | keep |  |
| `quorate` | boolean | not null | internal | keep |  |
| `turnout` | integer | not null | internal | keep | Register rows that voted |
| `declared_at`, `final_at`, `void_at` | timestamp | nullable | internal | keep |  |
| `void_reason` | text | required when void, at most 500 | internal | keep | Public with the result |
| `applied` | boolean | not null, default false | internal | keep | The subject's apply ran in the unit that made it final |

**`elections_tallies`**: realm members; subject none; append-only; a correction is a new row.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep | `elh_` |
| `contest_id` | ref `elections_contests` | not null; show-of-hands motions only | internal | keep |  |
| `for`, `against`, `abstain` | integer | not null, 0 or more | internal | keep |  |
| `entered_by` | account | not null | internal | keep (alias) |  |

**`elections_log`**: realm members; subject none; append-only; no retention.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep | `ell_` |
| `election_id` | ref `elections_elections` | not null | internal | keep |  |
| `action` | text | not null; a fixed code (notice-published, nominations-opened, eligible-counted, voter-added, voter-struck-off, voting-opened, voting-extended, voting-closed, counted, tie-drawn, declared, challenged, made-final, voided, cancelled) | internal | keep |  |
| `figures` | JSON | not null, numbers and ids only | internal | keep | Register size, ballots so far, a count id. Never a person's name or free text (0011) |
| `actor_role` | text | nullable; returning-officer, deputy, scrutineer, teller, system | internal | keep | Who acted, by role; core's audit row carries the account |

## Merge and erasure

- **M1, register.** When two accounts on one register merge, the handler keeps one row. If only one had voted, the kept row takes `voted` and `channel`. If both had voted in an election not yet final, both ballots stay (they cannot be found), the handler records the merge item `set-aside` with `onClose: 'keep'`, and the log gets `figures: { doubleVotes: 1 }` for the returning officer to weigh before declaring. Undo restores the second row.
- **M2, nominations.** Two live nominations in one contest after a merge: the handler keeps the more advanced one (valid over submitted over draft) and withdraws the other with the log noting a merge.
- **Erasure** anonymises official, nominee, supporter and register rows and keeps them, so counts, turnout and results stay true; ballots and counts hold nothing personal. A result keeps its nomination ids and shows "Former candidate". An erasure staged while its person is on the register of an election in voting waits until that election is final (the erasure handler answers `NOT_YET`), so turnout cannot change under a count.

## Departures from the kit

For the Integration thread: `elections_ballots` has no `created_at` or `updated_at` and is `WITHOUT ROWID`; the kit's `defineTable` needs an option for both (proposed `timestamps: false`, `withoutRowid: true`), refused on any table with a subject other than none. Retention counted from an election's final time, not a row's age, is the module's own task.
