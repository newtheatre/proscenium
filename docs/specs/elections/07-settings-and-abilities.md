# 6. Settings and abilities

Elections has 18 settings in eight groups, 10 abilities and 4 facts. No ability lets anyone see how a person voted; that is not a permission that exists (B9).

## Settings

Placed by Foundations' settings format on the module's generated page, `/admin/modules/elections`, one section per group. All are changed by holders of `elections.settings.manage`. An election copies the values it needs when it is scheduled, so changing a setting never alters an election already running. The three retention settings and `secrecy.minimum-group` are `onChange: 'confirm'`. Durations use the kit's DurationInput; the two reference lists use the requirement picker.

| Key | Kind | Default | Limits | Audience | Quotable | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| `elections.defaults.electorate` | requirement list | `fact:membership.voter` | at least one | staff | no | Who may vote, for a new election |
| `elections.defaults.candidates` | requirement list | `fact:membership.holder` | none | staff | no | Who may stand, for a new contest with no subject default |
| `elections.notice.least` | duration | 7 days | 0 to 60 days | public | yes | Least notice before nominations open (E3) |
| `elections.voting.shortest` | duration | 24 hours | 1 hour to 14 days | public | yes | Shortest voting window (E2) |
| `elections.reminders.before-close` | duration | 24 hours | 0 to 7 days; 0 turns it off | staff | no | When those who have not voted are reminded |
| `elections.ballots.receipts` | boolean | true |  | public | no | Offer voters a receipt code (B6) |
| `elections.ballots.shuffle-candidates` | boolean | true |  | public | no | Each voter sees candidates in a different order |
| `elections.ballots.ron` | boolean | true |  | public | no | New seat contests include re-open nominations |
| `elections.counting.default-method` | choice | stv | any contributed method | staff | no | Method for a new seat contest |
| `elections.nominations.manifesto-length` | integer | 3,000 | 500 to 10,000 characters | public | yes | Longest manifesto; 0 turns manifestos off, and the nomination form and candidates page then show only the ballot name and photo (NNT today has no manifestos) |
| `elections.nominations.one-contest` | boolean | false |  | public | yes | Whether a person may stand in only one contest per election |
| `elections.nominations.supports-per-person` | integer | 0 | 0 to 20; 0 is no limit | public | yes | How many nominations one person may support per contest |
| `elections.results.audience` | choice | members | members, public | staff | no | Who sees results, for a new election |
| `elections.results.challenge-for` | duration | 48 hours | 0 to 14 days | public | yes | Challenge window after declaration (D3) |
| `elections.secrecy.minimum-group` | integer | 5 | 3 to 50 | staff | no | Smallest number of ballots any breakdown, export or figure may show |
| `elections.retention.register` | duration | 1 year | 1 month to 7 years | staff | no | After final, register rows are anonymised |
| `elections.retention.ballots` | duration | 1 year | 1 month to 7 years | staff | no | After final, ballots are deleted; counts and results stay |
| `elections.retention.manifestos` | duration | 1 year | 1 month to 7 years | staff | no | After final, unsuccessful nominations' manifestos and photos are cleared |

The challenge window, notice and voting floor usually come from the theatre's constitution. The settings page says so; NNT's values are tab 9, question 7.

## Abilities

| Ability | Acts on | Risk | Owner | Implies | Purpose | Suggested holders |
| --- | --- | --- | --- | --- | --- | --- |
| `elections.election.view` | site | normal | ignored |  | See elections in the console: timetable, contests, counts of nominations and papers cast | `committee-member`; `membership-officer`; fact `elections.official` |
| `elections.election.manage` | site | privileged | ignored | election.view | Create and set up elections, appoint and stand down officials, cancel | `membership-officer`; `administrator` |
| `elections.election.run` | `elections.election` | privileged | ignored | election.view, count.view, register.check-in | Publish the notice, decide nominations, let in or strike off one person, extend voting, count, resolve ties, declare, answer challenges, make final, void, apply | Fact `elections.returning-officer` |
| `elections.register.check-in` | `elections.election` | normal | ignored |  | Find one voter by name and mark them voted in person; enter paper ballots and show-of-hands tallies | Fact `elections.teller` |
| `elections.register.export` | `elections.election` | privileged; `fresh: false`, `audit: 'read'` | ignored |  | After final, download who voted and by which channel, never choices | Fact `elections.returning-officer` |
| `elections.ballot.export` | `elections.election` | privileged; `fresh: false`, `audit: 'read'` | ignored |  | After declaration, download the shuffled ballots, choices only, for scrutiny | Fact `elections.official` |
| `elections.count.view` | `elections.election` | normal | ignored |  | See counts and stages before results are declared | Fact `elections.official` |
| `elections.nomination.view` | `elections.nomination` | normal | grants |  | See a nomination in full, including a rejection reason | Owner; fact `elections.returning-officer` |
| `elections.nomination.redact` | site | privileged | ignored |  | Search nominations for a person and redact them, for a data request | `administrator` |
| `elections.settings.manage` | site | privileged | ignored |  | Change the settings above | `administrator` |

Notes:

- **Voting and standing are not abilities.** The routes are `signed-in`; the service decides by a live check against the electorate at the moment of voting (B1, R2) and the candidate requirement (N1). An ability could be granted to someone not entitled; a requirement cannot.
- **The Owner is not exempt here.** Foundations' Owner exemption (23 November 2026) answers "may I act on my own record". It never lets anyone vote twice, stand while returning officer, or see a ballot's voter, because those are guards, not ability refusals.
- **A returning officer can vote.** They vote if they meet the electorate, like anyone else; they cannot stand or support (E1).
- **No role holds `election.run`.** Authority to run an election comes only from being appointed to it, so it ends when they are stood down and never carries into next year (0009).

## Facts

| Fact | On | Holds when | Standing |
| --- | --- | --- | --- |
| `elections.returning-officer` | `elections.election` | The account is the live returning officer or a live deputy of the election | No |
| `elections.official` | `elections.election` | Any live official of the election | No |
| `elections.teller` | `elections.election` | A live teller, deputy or returning officer of the election | No |
| `elections.candidate` | `elections.election` | A valid nomination in the election | No. Maps to nothing by default; a theatre may let candidates see the count with `elections.count.view` |

All four declare a holders resolver, so `factHolders` can list an election's officials for notices.

## Presets

| Preset role | Student society | Amateur company | Small venue |
| --- | --- | --- | --- |
| `committee-member` | election.view | election.view | election.view |
| `membership-officer` | election.view, election.manage | election.view, election.manage | not created |
| `administrator` | election.manage, nomination.redact, settings.manage | the same | the same |

Module on by default for the student-society and amateur presets; off for the small-venue preset, which rarely has a membership that votes.
