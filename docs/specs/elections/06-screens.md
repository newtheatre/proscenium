# 5. Screens

Elections has twenty-two screens across the public site, the account, the console, the live shell and Admin. They follow the interface spec's page conventions: Nuxt UI v4 first, inline validation with no browser pop-ups, fixed choices as dropdowns, settings on their subject's page, drag and drop with `@dnd-kit/vue` and a keyboard equivalent.

## Inventory

| # | Screen | Address | Who sees it | Notes |
| --- | --- | --- | --- | --- |
| 1 | Elections | `/elections` | Public for elections whose results audience is public; members' entries to those who meet the electorate | Current first, then past by year |
| 2 | An election | `/elections/[id]` | As 1 | Notice, timetable as a stepper, contests, candidates with manifestos (from close of nominations), results when declared |
| 3 | Stand for election | `/elections/[id]/stand` | Signed in and meeting a contest's candidate requirement | Choose contest, ballot name, manifesto with a live character count, photo, supporters by search of the register |
| 4 | Nominate someone | `/elections/[id]/nominate` | As 3, for someone else | The nominee is chosen by name from the electorate; sends an acceptance request |
| 5 | Answer a request | `/elections/requests/[id]` | The nominee or supporter named | Accept or decline, with the manifesto shown |
| 6 | Ballot paper | `/elections/[id]/vote` | Meets the electorate now, voting open, not yet voted | One page per contest on a phone, all on one page on a desktop; then a review step; wireframe below |
| 7 | Voted | `/elections/[id]/voted` | The voter, once | Receipt code shown once with Copy; "You can't change your vote" |
| 8 | Check a receipt | `/elections/receipt` | Anyone | Enter a code; answers which contests of which election hold it, never choices |
| 9 | Results | `/elections/[id]/results` | The results audience | Per contest: elected, unfilled seats, turnout, first preferences, a link to the stages |
| 10 | Count stages | `/elections/[id]/results/[contest]` | The results audience, after final; officials before | The stage table of screen 15 in read-only form |
| 11 | My elections | `/account/elections` | Signed in | What I can vote in, which I have voted in (never how), my nominations and their states |
| 12 | Elections list | `/console/elections` | `elections.election.view` or any official | Columns: title, state, voting window, turnout; New election |
| 13 | New election | `/console/elections/new` | `elections.election.manage` | Four steps: details and timetable; electorate and register mode; contests; officials. Saves as draft at each step |
| 14 | Election overview | `/console/elections/[id]` | Officials and `elections.election.view` | Timetable stepper with what happens next and when; actions for the state; counts of nominations, register, papers cast; tabs below |
| 14a | Contests tab | `…/[id]/contests` | As 14; edit with `elections.election.manage` before voting | Reorder by drag and drop; subject picker from `elections.subject` |
| 14b | Nominations tab | `…/[id]/nominations` | Officials | Grouped by contest; Valid and Reject with reason inline; supporter states |
| 14c | Register tab | `…/[id]/register` | Officials | Entitled now (entitled at close, once closed), papers cast, turnout; add or strike off one person with a reason; no list of who has voted (R4) |
| 14d | Count tab | `…/[id]/count` | Returning officer and deputy; scrutineers read | Run count, resolve ties, recount; wireframe below |
| 14e | Results tab | `…/[id]/results` | As 14d | Declare (all contests at once), challenges, make final, void, apply |
| 14f | Log tab | `…/[id]/log` | Officials; scrutineers | The election log, newest first |
| 15 | Meeting desk | `/live/elections/[id]` | Officials, tellers | Live shell. Find a voter by name to hand over a paper (ticks the register, in person); turnout counter live; enter a show of hands; enter paper ballots in batches |
| 16 | Module settings | `/admin/modules/elections` | `elections.settings.manage` | The settings of tab 6, by group |

The ballot paper never says how many people have voted, and none of screens 1 to 11 shows a breakdown under the minimum group.

## Wireframes

### Ballot paper (screen 6)

_Diagram in the specification doc: ballot paper on a phone · ranked contest, motion, review._

On a desktop the contests stack on one page with the review panel fixed at the side. The order of candidates on the paper is shuffled per voter by default (`elections.ballots.shuffle-candidates`), so the first name gains nothing from position.

### Count tab (screen 14d)

_Diagram in the specification doc: count tab · an STV contest stopped at a tie._

Once the count finishes, the stage table fills one column per stage with each transfer and the line "Alex Chen elected at stage 3 with 61.4 votes". Recount and Declare sit beside it; Declare is enabled only when every contest of the election has a finished count.

## Copy that matters

| Where | Words |
| --- | --- |
| Ballot paper, ranked contest | "Put the candidates in your order of preference. Rank as many or as few as you like. Your later choices only count if your earlier ones are elected or knocked out." |
| Ballot paper, RON | "Re-open nominations (RON): rank this above a candidate you would rather not see elected." |
| Review step | "Check your choices. Once you cast your vote you can't change it." Button: "Cast my vote" |
| Voted | "Your vote is in the ballot box. Nobody, including the returning officer, can see how you voted." |
| Already voted | "You've already voted in this election." with the channel: "online" or "in person" |
| Not on the register | "You aren't on the register for this election." Then the source's own reason and help from `core.requirement`, such as how long until the qualifying period is met |
| Tie | "Two candidates are tied and the rules can't separate them. Draw lots in the app, or record a lot drawn in the room." |
