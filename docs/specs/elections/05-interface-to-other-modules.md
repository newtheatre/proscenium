# 4. Interface to other modules

Elections talks to other modules only through core's services, two points of its own, contributions to others' points, facts and events (Foundations' four mechanisms). It requires nothing, so every arrow below works with the other side switched off.

## Manifest outline

| Section | Value |
| --- | --- |
| `id` | `elections` |
| `requires` | none |
| `uses` | `membership`, `governance`, `awards`, `communications`, `public-site` |
| `stability` | experimental |
| Records | `elections.election`; `elections.contest` (parent election); `elections.nomination` (parent contest, owner `account_id`); `elections.result` (parent contest) |
| Tables | twelve, tab 2 |
| Settings, abilities, facts | tab 6 |

## Points Elections declares

**`elections.subject`**: what a seat contest fills, or what a result does. Code point (contract `server/points/subject.ts`); a contribution is a server file `server/contributions/elections.subject/<file>.ts` whose default export is the subject, and the contribution's id is its kind.

| Member | Signature | Meaning |
| --- | --- | --- |
| `kind` | `<module>.<record>` | The reference prefix, such as `governance.post` |
| `label` | translation key | "Committee post" in the contest form |
| `options` | `(search?) => { ref, label }[]` | What the returning officer can pick |
| `describe` | `(ref) => { label, href? }` | The contest's subject as shown, with a link |
| `seats` | `(ref) => number` | Default seats |
| `candidateRefs` | `(ref) => string[]` | Default `core.requirement` references a candidate must meet |
| `term` | `(ref) => { from, to } \| null` | Default term dates for the contest |
| `apply` | `(unit, ref, result) => void` | Called once, in the unit that makes a result final. `result` = `{ resultId, contestId, elected: [{ accountId, order }], unfilled, termFrom, termTo, by }`, where `by` is the account recording it. Adds statements to the unit; never commits; may not read Elections' tables. Also tried at declaration in a unit never committed, so a refusal there names who clashes |

Governance contributes `governance.post` (options are posts marked electable; seats the post's seat count; candidateRefs the post's own requirements; term from `nextTerm`; apply adds each winner's term with source `elections.contest:<id>`), agreed with the Governance thread on 23 November 2026. Awards may later contribute `awards.type` (EL-44), whose apply issues the award to each winner.

**`elections.method`**: a counting method. Code point; a contribution exports `defineCountingMethod({ id, version, ballot: 'ranked' | 'marks' | 'motion', validate(choices, contest), count(ballots, contest, ties) => { stages, outcome, tieNeeded? } })`. `count` must be pure: no clock, no randomness, no reads. A tie it cannot break returns `tieNeeded` with the stage and the options, and the service asks the returning officer (C5). Elections contributes its own four: `stv`, `plurality`, `approval`, `motion`. A theatre's own module may add one (for example a Borda count) under `x-`.

## Services Elections offers

Named exports of `layers/elections/server/services.ts`.

| Service | Answers | For |
| --- | --- | --- |
| `resultsForSubject(ref)` | Final results whose contest had this subject: election title, date, elected accounts in order | Governance's post page ("Elected 3 March 2027") through `core.record-resolver` links |
| `openElectionsFor(accountId)` | Elections in nominations or voting the person may stand or vote in, with whether they have voted | The account home card; Communications |

## Services Elections calls

| Owner | Service | Why |
| --- | --- | --- |
| core | `requirements.check` | Candidate and voter eligibility, checked live (N1, R2) |
| core | `factHolders(name)` | Counting those entitled when voting closes, and the targets of notices (R5) |
| core | `notify` | Every notice in the table below |
| core | `attachFile`, file slot `elections.candidate-photo` | Candidate photos |
| core | `accountScope`, `inAccountScope` | Every read and guard by account |
| core | `ownRecordExempt` | Not used: no Owner exemption lets anyone vote twice or count their own election |
| governance | `nextTerm(postId)` | Only through Governance's own `elections.subject` contribution, so Elections never imports it |

## Contributions to other points

| Point | Contribution |
| --- | --- |
| `core.navigation` | Console "Elections" (people group, `elections.election.view`); account "Elections" (signed-in, `hideEmpty` on count `elections.open-for-me`); admin module page |
| `core.notification-type` | `elections.notice` (notice of election, to the electorate), `elections.nominations-open`, `elections.support-requested`, `elections.nomination-accept`, `elections.nomination-decided`, `elections.voting-open` (to everyone entitled now), `elections.voting-reminder` (to those entitled now who have no voted register row, worked out by the job, so nobody sees the list), `elections.voting-extended`, `elections.cast` (confirmation with no choices and no receipt code), `elections.results-declared`, `elections.cancelled`. All transactional, side members, channels email and inbox |
| `core.record-resolver` | election, contest, nomination, result |
| `core.file-slot` | `elections.candidate-photo`: image, 5 MB, access record |
| `core.file-access` | A photo is served to anyone once its nomination is valid and nominations have closed; before then to the nominee and officials |
| `core.count` | `elections.open-for-me`; `elections.nominations-waiting` (for officials) |
| `core.home-card` | "You can vote in …" for voters; "Nominations waiting", "Ties to resolve", "Ready to declare", "Hold a by-election" for officials |
| `core.account-section` | My elections: votes cast (which elections, never choices), nominations and their states |
| `core.public-component` | `::elections-current` (open and recent elections) and `::election-results` (one election's final results) for a theatre's own pages |
| `core.policy` | A page "How our elections work" quoting `elections.results.challenge-for`, `elections.notice.least` and `membership.voting.qualifying-period` |
| `core.privacy-record` | What the register and nominations hold, and that ballots hold nothing personal |
| `core.erasure-handler` | Waits (`NOT_YET`) while the person has a register row in an election in voting, closed or declared |
| `core.merge-handler` | Rules M1 and M2 |
| `core.health-check` | An election in candidates with no returning officer; an election closed for more than 7 days without declaration; a final result not applied |
| `core.measure` | `elections.ballots-cast` (sum), `elections.eligible-voters` (level: during voting, those entitled now; after close, eligible_at_close), `elections.turnout` (ratio of the two). `by`: `elections.election`, `committee-year`, `month`. Any row from fewer than `elections.secrecy.minimum-group` ballots answers `unsupported` (agreed with the Reports thread) |
| `communications.audience-source` | `elections.register`: everyone entitled to vote in one election, worked out when the mailing is sent. Never "has not voted"; reminders go only through `notify` |
| `core.realtime` channel | `elections:<id>:turnout`, the running count of papers cast, for the meeting screen; numbers only, sent no more than once every 10 seconds |

## Facts

Declared in tab 6. Read from `elections_officials` and `elections_nominations` at each request, never stored as grants: `elections.returning-officer`, `elections.official` (any of the four roles), `elections.teller`, `elections.candidate`. None is a standing. Elections consumes `membership.voter` and `membership.holder` only as `fact:` references inside requirement lists, never by name in code.

## Events

Announced (payloads ids, counts and enums only):

| Event | When | Payload |
| --- | --- | --- |
| `elections.election.scheduled` | Notice published | `electionId` |
| `elections.election.voting-opened` | Voting opens | `electionId`, `entitledNow` |
| `elections.election.voting-closed` | Voting closes | `electionId`, `turnout` |
| `elections.election.cancelled` | Cancelled | `electionId` |
| `elections.nomination.decided` | Valid or rejected | `nominationId`, `contestId`, `state` |
| `elections.result.declared` | Declared | `electionId`, `resultIds` |
| `elections.result.final` | Made final | `resultId`, `contestId`, `subjectRef`, `applied` |
| `elections.result.voided` | Voided | `resultId` |

No event is announced when a ballot is cast (B3).

Heard: `governance.post.vacant` (`postId`, `vacancies`) puts "Hold a by-election" on officials' home card with the post pre-filled. Nothing else.

## Jobs and tasks

| Name | Kind | Lane or schedule | Does |
| --- | --- | --- | --- |
| `elections.count-entitled` | job | bulk | At voting close, counts the accounts entitled (R5) in chunks and writes eligible_at_close; the election cannot be declared until it reports done |
| `elections.send-notices` | job | bulk | Fans out a notice to those entitled now through `notify`, in chunks |
| `elections.count-contest` | job | prompt | Runs one count; stores it; or records that a tie needs resolving |
| `elections.advance-elections` | task | every 5 minutes | Moves elections whose time has come (tab 3) and queues their notices |
| `elections.prune` | task | daily at 03:30 | Deletes ballots and anonymises register rows past their retention after final |
