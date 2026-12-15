# 7. Stories

Forty-six stories, EL-01 to EL-46: 11 gate, 23 first release, 12 later. The new prefix EL is not used by any other spec. The gate is the least that lets NNT run one secret online committee election end to end; first release adds everything a contested election at a general meeting needs; later is everything else.

## Gate

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| EL-01 | As an administrator, I switch Elections on | The manifest, twelve tables and settings exist; the module page and console entry appear for holders; with Membership off the defaults' references answer unavailable and the setup page says so | Foundations kit |
| EL-02 | As someone who manages elections, I create a draft election with its timetable and a seat contest for a position named in free text | Times are validated against E2 inline; the electorate defaults from the setting; the draft is visible only in the console | EL-01 |
| EL-03 | As someone who manages elections, I appoint a returning officer | The returning officer gains `elections.election.run` on that election only, through the fact; appointing a nominee or supporter is refused with `elections.official-conflict` | EL-02, Identity facts |
| EL-04 | As a returning officer, I publish the notice and the clock takes over | The election is scheduled; the task moves it through nominations, candidates, voting and closed within five minutes of each time; every move is a log entry | EL-03 |
| EL-05 | As a member, I stand for election with a ballot name and a manifesto | The candidate requirement is checked on submit; one live nomination per contest in the account scope; the manifesto respects the length setting with a live count | EL-04, core.requirement |
| EL-06 | As a returning officer, I mark nominations valid or rejected | A rejection needs a reason, shown only to the nominee; at close the requirement is checked again; candidates become visible to the electorate only at close | EL-05 |
| EL-07 | As a voter, I am checked against the electorate at the moment I vote | Eligibility is checked when the paper opens and just before the cast unit; a membership started during voting can vote and one lapsed before voting cannot; an unavailable source refuses with its reason; at close the number entitled is counted once into eligible_at_close | EL-04, factHolders |
| EL-08 | As a voter, I cast my ballot paper once | Register tick and ballots commit in one batch; a second attempt from any device writes nothing and says I have already voted; ballots have random ids and no time; the paper is idempotent on retry | EL-07 |
| EL-09 | As a returning officer, I count each contest by STV (Scottish rules) or plurality, with RON | Stages and outcome stored with the ballot digest; the reference elections in tab 8 give their published results; RON elected leaves a seat unfilled | EL-08 |
| EL-10 | As a returning officer, I resolve a tie the rules cannot break | STV looks back to earlier stages first; otherwise the count stops; a lot drawn in the app or entered from the room is recorded and the count resumes | EL-09 |
| EL-11 | As a returning officer, I declare every result at once, and they become final after the challenge window | Results show to their audience at declaration; the task makes them final when the window ends; the public page shows elected, unfilled seats and turnout | EL-09 |

## First release

### Standing

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| EL-12 | As a member, I nominate someone else, who accepts or declines | The nomination waits for acceptance; only the nominee can accept; declining ends it | EL-05 |
| EL-13 | As a nominee, I ask members to propose and second me | Supporters must meet the electorate when they confirm and not be the nominee; each confirms or declines themselves; the nomination submits when it has enough | EL-05, EL-07 |
| EL-14 | As a candidate, I withdraw | Before voting opens I leave the paper; after, my name shows "Withdrawn" and the count excludes me before stage 1 | EL-09 |
| EL-15 | As a candidate, I add a photo | Stored in the slot; served publicly only once valid and nominations have closed | EL-05, core files |

### Contests and voting

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| EL-16 | As a returning officer, I put a motion with a threshold | Yes, no and abstain; carried by the threshold of yes and no; abstentions shown but not counted | EL-09 |
| EL-17 | As a returning officer, I use approval voting for a contest | Voters mark any number; most marks win; ties go to EL-10 | EL-09 |
| EL-18 | As a voter, I see every contest on one paper and may skip any | One ballot per contest per paper, blank where skipped; ballots per contest equal papers cast | EL-08 |
| EL-19 | As a returning officer, I use an electorate that is not a membership fact | Any fact whose holders can be counted works for voting; other requirements are refused at publishing, so the electorate and turnout are exact (E4, E1 of lane C's review) | EL-08 |
| EL-20 | As a returning officer, I let in someone the electorate misses, or strike someone off, with a reason | Refused once they have voted or voting has closed; logged with numbers only | EL-07 |
| EL-21 | As a voter, I keep a receipt and check it later | The code shows once; the check page confirms which contests hold it and shows no choices; the code is never emailed or logged | EL-08 |
| EL-22 | As a member, I am told about the election at each stage | Notices for notice of election, nominations open, support and acceptance requests, decisions, voting open, a reminder to those not yet voted, a cast confirmation without choices, results, cancellation | EL-04, core notify |
| EL-23 | As a returning officer, I extend voting with a reason | Only while open, never shorter, never past the meeting; a notice goes to the register | EL-04 |
| EL-24 | As a returning officer, I set a quorum | An inquorate contest's result leaves seats unfilled and motions not carried, and applies nothing | EL-11 |
| EL-25 | As a voter or candidate, I challenge a result within the window | The returning officer dismisses, recounts or voids; a different recount voids the old result and declares a new one with a fresh window | EL-11 |
| EL-26 | As a returning officer, I elect to a Governance post and the term starts when the result is final | Subject picker lists electable posts; seats and candidate rules default from the post; `apply` runs in the final unit; with Governance off the result shows "Not applied" and can be applied later | EL-11, Governance |

### Meetings

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| EL-27 | As a teller at a general meeting, I find a member and give them a paper ballot | Marks them voted in person; refused if they voted online; turnout updates live on the desk | EL-08, live shell, realtime |
| EL-28 | As a teller, I enter paper ballots | Entered in batches of at least the minimum group, shuffled before insert; spoilt papers counted as invalid | EL-27 |
| EL-29 | As a returning officer, I record a show of hands on a motion | Totals stored; a correction is a new tally; the result uses the latest | EL-16 |

### Record and care

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| EL-30 | As a scrutineer, I read the election log | Every stage, change, tie and decision, newest first, numbers only | EL-04 |
| EL-31 | As the platform, I merge and erase people without changing a result | Rules M1 and M2; an erasure waits while the person is on a register not yet final | EL-08, Identity merge and erasure |
| EL-32 | As the platform, I prune after the retention periods | Ballots deleted, register anonymised, unsuccessful manifestos cleared; results and counts stay | EL-11 |
| EL-33 | As Reports, I read turnout | `core.measure` figures as tab 4; any breakdown under the minimum group answers unsupported | EL-11, core.measure |
| EL-34 | As a member, I see my elections and what is waiting for me | Account section and home cards; never how I voted | EL-08 |

## Later

| Id | Story | Done when | Needs |
| --- | --- | --- | --- |
| EL-35 | As a returning officer, I hold a by-election when a post falls vacant | `governance.post.vacant` puts "Hold a by-election" on the home card with the post filled in | EL-26 |
| EL-36 | As a scrutineer, I export the ballots after declaration | Shuffled, choices only, no ids; audited read | EL-11 |
| EL-37 | As a returning officer, I export who voted after the result is final | Names and channel only; audited read | EL-11 |
| EL-38 | As a theatre, I show elections in my own pages | `::elections-current` and `::election-results` | EL-11, public site |
| EL-39 | As a member, I read how our elections work | A policy page quoting the live settings | EL-01, core.policy |
| EL-40 | As a publicity officer, I mail an election's register | Audience source `elections.register`; never a "not voted" list | Communications |
| EL-41 | As a theatre, I add my own counting method | A module contribution to `elections.method` passes the method contract tests | EL-09 |
| EL-42 | As a returning officer, I copy last year's election | Contests, subjects, electorate and offsets copied; times moved by a year; no people copied | EL-02 |
| EL-43 | As a member, I put a question to the candidates | Questions and answers on the election page, moderated by the returning officer | EL-06 |
| EL-44 | As a committee, we put an honour to a members' vote | Awards contributes `awards.type`; apply issues the award to each winner | Awards |
| EL-45 | As a returning officer, I count by Meek STV | A second STV method with its own reference tests | EL-41 |
| EL-46 | As a member without an account, I vote from a one-time link | A link token per register row, sent once; the cast guard is the same | EL-08, link tokens, question 9 |
