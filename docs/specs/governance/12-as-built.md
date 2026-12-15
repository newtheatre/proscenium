# 11. As built

What the build of Governance does, slice by slice, where it differs from parts 1 to 10, and what is still to come. Each section is written with the pull request that lands it.

## Bodies, posts and terms (GV-01 to GV-04)

The module `governance` is switchable. It has five tables, all from part 2: `governance_bodies`, `governance_posts`, `governance_terms`, `governance_term_ends` and `governance_term_listings`. Terms and their ends are append-only, enforced by triggers. The record types are `governance.body`, `governance.post` (parent body) and `governance.term` (parent post, owned by its holder).

**Routes.** Each route checks one ability:

| Route | Ability | Story |
| --- | --- | --- |
| `GET /api/governance/bodies` | `term.view` | GV-01 |
| `POST /api/governance/bodies`, `PATCH /api/governance/bodies/:id` | `body.manage` | GV-01.1 |
| `POST /api/governance/bodies/:id/posts`, `PATCH /api/governance/posts/:id` | `post.manage` on the body | GV-01.2, GV-01.3 |
| `GET /api/governance/posts/:id` | `term.view` | The post page's data: post, body and terms |
| `POST /api/governance/posts/:id/terms` | `term.manage` on the post | GV-02 |
| `POST /api/governance/terms/:id/end` | `term.manage` | GV-03.1, GV-03.4 |
| `POST /api/governance/terms/:id/resign` | Signed in; only the holder | GV-03.2 |
| `PUT /api/governance/terms/:id/listing` | Signed in; the holder, or `term.manage` | GV-06 |

**The rules as built.**

- **T1 (seats).** The insert counts the distinct holders, merged accounts once, whose terms overlap the new dates. It succeeds only while that count is below the seats. A refusal names the holders in the way.
- **T2 (requirements).** Checked through `core.requirement` when the term is recorded. A source that is off counts as met, since the requirement restricts who may hold the post.
- **T3 (not yourself).** Checked by the service when recording or ending a term. The ability `term.manage` acts on a post, which has no owner column, so `owner: 'refuses'` cannot express it. An Owner is exempt, through the kit's `ownRecordExempt`.
- **T4 (dates).** A pure function in `server/term-dates.ts`. A year-end term ends on the next year end on or after its first day.
- **T5 (ending early).** An end is kept to one row per term by its key, and by a conditional insert.
- **T6 (resigning).** Recorded with reason `resigned`, from today onwards.
- **T7 (vacancy).** Announced when a term ends before its planned last day and the post then has fewer holders than seats.
- **T8 (listing).** An upsert of the listing row. Whoever writes it is recorded as `agreed_by`.

**Facts.** `governance.member-of` and `governance.post-holder` are standing and pinnable. They are worked out on each request from terms and the theatre's date (`server/office.ts`), and both list their holders.

- With no record in hand, they hold for any body or any post.
- With a post or a term in hand, member-of judges that post's body.
- Out of the box, member-of maps to `governance.term.view`. post-holder maps to nothing until the later slices add their abilities.

**Services** (`#modules/governance`): `listPosts`, `nextTerm` and `currentTerms`, as part 4 names them.

**Deviations.**

- **Inline errors are checked first.** A duplicate post key is checked before the write, so the refusal can name the field. The write's own predicate still guards two saves at once.
- **Requirement sources came with GV-17.** See "Office as a requirement" below. A post saved earlier with `fact:governance.member-of` keeps it; core answers that for any body.

**Not yet built.**

- everything from the document register onwards

## The console's Committee, Body and Post screens (part 5)

The Committee screen (`/console/governance`, menu Governance > Committee, ability
`governance.term.view`) lists every live body the reader may see, in order, each with its posts in
constitution order. A post's row says who holds it and until when, and shows **Vacant** or how many
seats are free; **Name hidden** marks a holder who chose not to be named publicly. Whoever
records terms sees **Record a term** on a row with a free seat; right-clicking a row, or its menu,
offers recording, ending each holder's term and editing the post.

- **New body** (ability `governance.body.manage`) opens a dialog: name, description and whether it
  shows on the public page. **New post** opens a side panel: name, key (filled from the name until
  edited), what the post does, the post's own address, seats, how long a term lasts (number of days
  only when the rule asks for it), whether it is filled by election, and whether it is listed.
- A body's settings (posts count, free seats, whether it is public, Edit body, Archive or Restore)
  are a side panel on Committee; the Body screen was removed on 6 December 2026 (below).
- The Post screen (`/console/governance/posts/:id`) shows every term of the post, newest first,
  with its state (Starts later, In office, Ended), capacity, dates and end reason. **Record a term**
  is the main action; a term not yet ended can be ended from its row.
- Record a term picks the person from `GET /api/governance/posts/:id/people` (ability
  `governance.term.manage` on the post, at least three letters), so recording terms does not need
  the site-wide people search. The end date is left empty to follow the post's rule.
- End a term asks why and the last day in office. **Recorded in error** asks no date: the term is
  removed from history (its last day becomes the day before it started).

Routes added: `GET /api/governance/committee` (`{ bodies, archived, mayManageBodies }`), `GET
/api/governance/bodies/:id` (one body's view and `mayManageBody`) and the people picker above. A
member of one body, holding `governance.term.view` through **Member of a body**, sees only that body
on the Committee screen and is refused another body's view.

## The public committee page, listing consent and Your posts (GV-05, GV-06, GV-22)

**Public components.** A theatre's own page shows who runs it with `::committee`: every listed,
live body, its listed posts in order, each post's own address as a link, and its holders. A holder
is named only once they agree; until then the post's name stands alone, never a blank. A post with
no holder says "Vacant". The page ends with the date a listed term last changed (recorded, ended or
its listing chosen). `:post{of="treasurer"}` puts one post inline: its holders (the default, or the
post's name while none is named), `field="name"` the post's name, `field="address"` its address.
Both read `GET /api/governance/committee/listed` (public), which never carries an account id or a
personal address.

**Out of date.** With `governance.committee.out-of-date-notice` on (the default), a body's list says
"This list may be out of date" from `governance.handover.grace` (1 month, 0 to 3 months) after the
latest committee year end until a term of that body starting after the year end is recorded. With no
year end set it never says so.

**Consent.** Recording a term sends the holder the `governance.term-started` message (email and
inbox), which says they can choose how they are shown. While `governance.committee.listing-default`
is "ask", a current or upcoming term whose holder has not chosen puts a notice on My account until
they do. "Named unless they say no" records the choice as made; "Not named unless they say yes"
asks nothing.

**Your posts** (`/account/posts`, on My account for anybody who has held a post): every term,
current and upcoming first, with its body, capacity and dates. A term not yet over says how the
public page shows the holder, with **Change how you are shown** (shown or not, the name to show, a
line about them) and **Resign** (from today, or a later last day). `GET /api/governance/mine`
answers the page.

**Deviations.** The spec writes `:post{key}`; Vue keeps `key` for itself, so the attribute is `of`.
The spec also asks CI to refuse an unknown key, but post keys are the theatre's data, made in the
console, so nothing at build time knows them: an unknown or unlisted key shows nothing. The handover
pack on Your posts waits for the handover slice.

## The document register, server side (GV-07 to GV-09, part 4)

**Kinds.** Each module declares the kinds of document it keeps through `governance.document-kind`
(id, label key, the record type it `attachesTo`, the duration setting its review period reads, its
`signOffAbility`, `separateSigner`, `createAbility`, `mayBePublic`). Governance declares policy
(reviewed every `governance.documents.default-review`, 1 year by default, 1 month to 5 years; signed
off by someone other than the uploader), minutes and constitution (signed off, never reviewed) and
other (no sign-off: a version is in force once filed). A kind whose module is off is not offered.

**Documents.** `POST /api/governance/documents` files a draft: a kind, a title, an optional summary,
exactly one owner (a post or a person), an optional review period of its own in days, and a
visibility of staff (the default) or members. Document managers create any kind; a kind's
`createAbility` on the attached record lets others create that kind. `PATCH .../documents/[id]`
(managers) changes the details, owner included. `GET /api/governance/documents` lists what the person
may view, most urgent first (lapsed, review due, draft, current, retired), each with what the person
may do; `?recordType=&recordId=` narrows it to one record's documents. `GET .../documents/[id]` adds the
versions, newest first, each with its file link and sign-offs.

**State** is worked out on each read, never stored: retired once `retired_at` is set; draft with no
version in force; lapsed from the day after `next_review_on`; review due from
`governance.documents.due-warning` (30 days by default) before it, the review day included; otherwise
current. The version in force is the latest approved one, or the latest filed for a kind without
sign-off, so a newer version waiting for sign-off shows as `latest` above `current`.

**Versions and sign-off.** A file uploaded to the `governance.document-version` slot is filed with
`POST .../versions` as the next number, by an insert that refuses when another upload took it
(`governance.document.version-taken`). The owner may upload: the person named, or anyone holding the
owning post today, through the `governance.owns-document` fact (defaults to
`governance.document.upload`). `POST .../sign-off` approves the latest version, or with
`reviewed-unchanged` signs the version in force again; either sets `next_review_on` to today plus the
document's or the kind's period in the same batch, and records the posts the signer holds as the
capacity. Where the kind wants a separate signer, the uploader of that version is refused unless an
Owner. The ability is the kind's `signOffAbility` on the attached record, or on the document for a
standalone kind.

**Retire and publish.** `POST .../retire` (managers or the owner) sets `retired_at`; nothing more can
be filed or signed. `POST .../publish` (`governance.document.publish`, privileged, so a fresh strong
sign-in) makes a kind that may be public public.

**Reading files.** Version files are record-access files. A document viewer reads every version's
file; anyone else reads only the version in force, and only while the document is public, or members
and they are a member.

**Deviations.** D9 says the file's access becomes public in the same batch. The file keeps record
access instead and `core.file-access` lets anyone read the version in force of a public document, so a
later version or a document made private again needs nothing changed on the files. Review reminders
and lapsing (D7, GV-09), the screens, policy tracking (GV-21) and the documents tab on other records
follow in their own slices.

## The register's screens (screens, "Documents (register)")

**Documents** (`/console/governance/documents`, in the console's Governance menu for anyone with
`governance.document.view`) lists the documents most urgent first: lapsed, review due, drafts, then
current, by title within each, and retired ones below a divider. Each row shows the kind, the review
date and "Version 2 waiting for sign-off" where one waits, with its state as a word and an icon. The
kind filter is a searchable dropdown and the search icon finds by title. A row's menu, and a right
click on it, offers only what the person may do now: Upload a version, Sign off, Review unchanged,
Make public, Retire. **New document** (document managers) asks for the kind, title, summary, the
owner (a post, chosen from the live posts, or a person, found by name through
`GET /api/governance/documents/owners`), a review period of its own in days, and staff or members.
Only standalone kinds are offered there; a kind that belongs to a record is added from the record.

**Document** (`/console/governance/documents/[id]`) shows the kind, owner, next review date, who can
read it and the version in force, then every version newest first: who uploaded it and when, what
changed, "In force" or "Waiting for sign-off", a link to open the file, and each sign-off with the
signer's name and posts. Upload a version is the main action; it sends the file, waits while it is
checked, then files it. Sign off, Review unchanged, Make public and Retire ask first, and Edit
details is in the same menu for managers.

## Review reminders and lapsing (D7, GV-09)

The task `governance.document-reviews` runs daily at 07:00. A document entering review due (from
`governance.documents.due-warning` before its review date) is announced as
`governance.document.review-due`, and each owner gets one `governance.document-review-due` digest a
day listing every document of theirs that came due, linking to the register. A post-owned document's
owners are whoever holds the post that day. From the day after the review date the document is
announced once as `governance.document.lapsed`, and its owners and every holder of
`governance.document.manage` get `governance.document-lapsed`, linking to the document. Each document
is told once per review date: the columns `review_warned_for` and `lapse_announced_for` record the
date it was told for, so a sign-off that moves the date makes it due to be told again, and running
the task twice tells nobody twice. Retired documents are never told. Filing a version and signing off
announce `governance.document.filed` and `governance.document.signed-off`. None of these events
leaves for a webhook.

## Feedback, server side (GV-10, GV-11; F1 to F3)

`POST /api/governance/feedback` takes a kind (bug or idea), the words, the page's path, the shell,
the module and up to ten recent failed requests (method, path, status, time). Paths keep no query
string or fragment. The server adds the browser's user agent. A shell not in
`governance.feedback.shells` (console and live by default) is refused. A person may send
`governance.feedback.per-day` reports (10 by default) in any rolling day: the next is refused,
saying how long until another may be sent. Each report announces `governance.feedback.received`
with its id, kind, shell and module only.

`GET /api/governance/feedback` (`governance.feedback.triage`, privileged, every read audited) lists
new reports first, then the rest newest first, with the reporter's name and who handled each.
`POST .../feedback/[id]/triage` moves a report: from new to acknowledged, forwarded (with a link),
done or dismissed; from acknowledged or forwarded to done or dismissed; never back to new. The move is
conditional on the state it comes from, so a second triager acting on the same report is told it has
moved. The first move records who handled it and when. Reports are deleted after
`governance.feedback.keep-for` (2 years by default) by the core retention sweep; erasure redacts the
words and the triage note and clears the user agent and failures.

**Deviations.** Sending needs only a sign-in, not a `governance.feedback.send` ability: the button
shows only in the shells the theatre chose, which are staff shells by default, and the daily limit
bounds it. The event leaves out the page path, which the kit's payload rules do not allow as free
text; a receiver reads it through the API. Moving a report asks for a fresh sign-in; reading the
queue does not. The path is not yet checked against the site's routes.

## Feedback screens (GV-10, GV-11)

**Send feedback** is a button in the top bar of each shell the theatre chose (`governance.feedback.shells`:
the console and Live pages by default; the members' area may be added). It opens a sheet, from the
bottom on a phone: the kind (something is wrong, or an idea) and the words. The page's path and module
and the last ten failed requests on this page go with it. Sending closes the sheet with a toast and
leaves the screen as it was, so a live screen is never interrupted. The button is a kit shell tool
(`core.shell-tool`, see `docs/kit/interface.md`).

**Feedback** in the console (`/console/governance/feedback`, `governance.feedback.triage`) lists the
reports with a state filter. Each row shows the words, the kind, who sent it, the page and when, then
what had just failed, where it was forwarded, who handled it and the browser. A row's menu offers only
the moves its state allows; Forward asks for a link.

`tests/e2e/governance-feedback.spec.ts` sends a report from the console's bar (refused empty first)
and acknowledges it then marks it done in the queue, with axe on each screen.

A console home card, "Feedback waiting", counts new reports for whoever may triage them. In the queue,
done and dismissed reports sit below a divider, and a report's triage note shows under it.

**Not yet:** the members' area is off until a theatre adds it.


## Handover packs, server side (GV-12 to GV-14; H1 to H5)

**Opening.** The daily task `governance.open-handovers` (06:00) opens a pack for each live post whose
earliest-ending term in office ends within `governance.handover.opens-before` (6 weeks), for the year
starting the day after that term's last day. A vacant post gets one, with no outgoing holder, once the
committee year end (`core.organisation.year-end`) is that close. The (post, year) key is on the
insert's predicate, so a second run opens nothing. The post's live checklist is copied in and the
outgoing holder is told (`governance.handover-opened`).

**Checklist.** `GET` and `PUT /api/governance/posts/[id]/checklist` (`governance.handover.manage`):
the whole list is saved at once; lines left out are archived, so packs already open keep their copies.

**Writing.** `GET /api/governance/handover` lists the packs a person may open (every pack for a
manager); `GET .../handover/[id]` gives the checklist, notes, the post's documents as they stand, the
sections and what the reader may do. Notes (`POST .../notes`, `PATCH` and `DELETE .../notes/[noteId]`)
and added lines (`POST .../items`) are refused once the pack is received; ticking
(`POST .../items/[itemId]/tick`) stays open to either holder. Writers are whoever manages handover, the
outgoing holder in their grace, and holders of `governance.handover.write` on the post, which the facts
`governance.post-holder` and the new `governance.handing-over` give by default.

**Ready.** `POST .../ready`, by the outgoing holder or a manager, moves open to ready and stores each
section of `governance.handover-section` as it stands, with the time. A section that throws, or whose
blocks break the contract (anything not text, figures or on-site links, or carrying an account id or
an email address), is stored as not available and the pack still becomes ready. Until then sections
are read live. Governance contributes two: the documents the post owns, with their state, and the
post's terms in the year handed over, by dates and capacity. The incoming holder is told
(`governance.handover-ready`) if their term is recorded; otherwise the listener on
`governance.term.started` records them as incoming and tells them then.

**Who is incoming** (corrected 1 December 2026, G2 and G3). The incoming holder is the holder of the
post's next live term: the first to start within the year the pack hands over into, leaving out a
term recorded in error or one that has already ended. Telling them, the listener, the pack's
"incoming" name, Your posts and the home card's count all use that one rule (`nextTerms` in
`handover/packs.ts`), so someone whose term was recorded in error, or who holds a term a year or
more further off, is neither told nor let in. A term the listener recorded as incoming gives way if
it stops being live.

**Received.** `POST .../receive` is refused to anyone but the holder of the post's next live term,
records that term on the pack, and tells the outgoing holder (`governance.handover-received`). `governance.handing-over`
ends `governance.handover.grace` (1 month) after the outgoing term's last day; the task then makes any
pack still open ready, so the incoming holder still gets it.

**Deviations.** There is no `governance.handover.redact` ability yet: the kit has no table option to
register a redaction search, so erasing the author redacts their notes and a named third party waits
for staff redaction tooling. Governance's "open feedback the holder sent" section is left out, since a
report is about a person. A section stored as not available has null blocks. Attachments
(`governance.handover-pack` / attachments) came on 1 December 2026 (below, under the screens).

## Handover screens (screens, "Handover pack"; GV-12 to GV-14)

**Handover** in the console (`/console/governance/handover`) lists the packs a person may open: every
pack for whoever manages handover, else the packs they are handing over or receiving. Each row names
the post, the year it hands over into, the outgoing holder and the state (being written, ready,
received).

**The pack** (`/console/governance/handover/[id]`, a record page) shows who is handing over, who is
taking over, the year and until when the outgoing holder keeps it. The main action follows the state:
Mark ready for the outgoing holder or a manager, Mark as received for the incoming holder; both confirm
first. Below: the checklist, each line ticked with who ticked it and a line added to this pack only;
the notes, each a heading and Markdown, added and changed in a side sheet (a bottom sheet on a phone);
the post's documents as they stand; and each contributed section, "As at" the day the pack was marked
ready, or "Not available".

**The post page** gains a Handover checklist tab for whoever manages handover: lines written, moved up
and down, removed and saved together. Its menu gains **Open handover**
(`POST /api/governance/posts/[id]/handover`), which opens the post's next pack now rather than waiting
for the daily task, or goes to the pack already open; a post whose terms have no end date is refused.

`tests/e2e/governance-handover.spec.ts` writes the checklist and opens the pack as a manager, ticks a
line, writes a note and marks it ready as the outgoing holder, and receives it as the incoming holder,
with axe on each screen.

**From Your posts.** An incoming holder whose term has not started may hold nothing in the console, so
Your posts (`/account/posts`) lists the packs they take over once each is ready, and opens the same
pack screen at `/account/posts/handover/[id]` in the account area. `GET /api/governance/mine` returns
them as `handovers` (`{ id, postName, state }`, ready first, then received). The ready notice
(`governance.handover-ready`) links there too. The browser test receives the pack this way, as a person
with no abilities.

**On the members' home.** While a pack is ready for them, the incoming holder also sees the card "Your
handover" (`governance.incoming-handover`, counted by the count of the same name) on the members' home.
It opens the pack when there is one, and Your posts when there are more. It stops once they receive it.

**Files (1 December 2026).** A pack holds up to 20 files (PDF, PNG, JPEG or WebP, up to
`core.files.document-limit` each) in the slot `governance.handover-attachment`, owner
`governance.handover-pack`, ability `governance.handover.write`, access `record`. A file goes up to
core's upload route, is waited for until its check passes, then is put in the pack with
`POST /api/governance/handover/[id]/attachments` (`{ fileId }`) and taken out with
`DELETE .../attachments/[fileId]`; both need the same access as notes and are refused once the pack is
received, with the guard on its own statement in the same batch. The pack's page lists them under
"Files", each opened in a new tab, and `GET /api/governance/handover/[id]` returns them as
`attachments`. Governance's `core.file-access` contribution for `governance.handover-pack` serves them
to whoever may open the pack: its holders, the incoming holder and whoever manages handover. The
upload helper is shared with a document's next version (`useCheckedUpload`).

## Meetings, server side (GV-23; M1 to M8)

Three tables: `governance_meetings` (`gvm`), `governance_meeting_items` (`gva`) and
`governance_meeting_attendance` (keyed by meeting and account). Bodies gain `quorum` and
`minutes_post_id`, both set through `PATCH /api/governance/bodies/[id]`; a quorum larger than the body's
seats in total is refused. Two settings, `governance.meetings.agenda-notice` (7 days) and
`governance.meetings.minutes-due` (14 days); two abilities on a body, `governance.meeting.view` (given
by `governance.member-of`) and `governance.meeting.manage` (implies view and finding people).

Routes, all under `/api/governance/meetings`:

| Route | Who | What it does |
| --- | --- | --- |
| `GET /` | signed in | The meetings of every body the reader may see, upcoming first; drafts only for managers |
| `POST /` | `meeting.manage` on the body | A draft with "Apologies", "Minutes of the last meeting" and "Matters arising" |
| `GET /[id]` | `meeting.view` | The meeting, its agenda (reserved items only for members and managers, M8), attendance for managers, and the reader's own status |
| `PATCH /[id]` | `meeting.manage` | M1: changes until held; once the agenda is out, moving the time, place or link tells everyone sent it |
| `POST /[id]/items`, `PATCH` and `DELETE /[id]/items/[itemId]`, `PUT /[id]/items/order` | `meeting.manage` | The agenda, until held. Each change after sending tells those sent it, naming a reserved item only as "a members-only item" |
| `POST /[id]/agenda` | `meeting.manage` | M2, M3: refuses without a reason inside the notice, never otherwise; fixes who is expected (the body's holders today, by subquery) and sends each the agenda |
| `POST /[id]/apologies` | the expected person | M4: until the start; `{ apologies: false }` takes them back |
| `PUT /[id]/attendance`, `POST /[id]/attendees` | `meeting.manage` | M4: from the start until the minutes are approved; someone added later is expected only if they hold a post of the body on the day |
| `POST /[id]/held` | `meeting.manage` | M5, M6: from the start; sets `quorum_met` from present holders (null with no quorum, never refused) and opens the minutes |
| `POST /[id]/cancel` | `meeting.manage` | M7: from draft or agenda sent, with a reason; tells everyone sent the agenda |
| `GET /[id]/minutes-draft` | `meeting.manage` | A Markdown draft of the minutes from the agenda, attendance and quorum line |
| `GET /[id]/calendar.ics?k=` | anyone with the link | The meeting as a calendar file, from the agenda email |

**Minutes.** The `governance.minutes` kind now attaches to `governance.meeting`, and meeting managers
may create one. Marking held creates it, owned by the body's minutes post or else by whoever marked it
held. Approving its latest version by ordinary sign-off (`governance.document.sign-off`, checked on the
meeting, so a grant on the body reaches it) moves the meeting to minutes approved in the same batch and
announces `governance.minutes.approved`; a later correction leaves it there. The health check
`governance.minutes-unwritten` warns of a held meeting with no version `minutes-due` after it ended.

**Events and messages.** `governance.meeting.agenda-sent`, `.cancelled`, `.held` and
`governance.minutes.approved`, webhook-eligible, with ids only. Notifications `governance.agenda-sent`,
`governance.meeting-changed` and `governance.meeting-cancelled`.

**Calendars.** `core.calendar-feed` `governance.meetings` (C-70) lists the meetings of anyone sent the
agenda or holding a post of the body today, from sending, titled with the body and kind only;
cancelled ones show cancelled and apologies show free. `core.person-busy` `governance` (C-66) holds the
expected at live meetings unless they sent apologies.

**Deviations.** Busy time is read from attendance when asked, not written as rows, so cancelling frees
it with no rows to remove. The agenda email links the calendar file rather than attaching it.
Document versions are files, so the minutes draft is offered as Markdown to write up and upload as
the first version, not stored as one. Agenda notes are classed internal, since agenda papers are the
committee's business; a matter about a person belongs in a reserved item. Guests with no account are
a line in the minutes. The screens, Your meetings and the Availability "Committee meeting" target
come next.

## Actions, server side (GV-29; X1 to X4)

`governance_actions` (`gvx`): words, one owner (a post of the body or a person), an optional due date,
and the meeting and item it came from when it came from one. The setting `governance.actions.reminder`
(3 days); the ability `governance.action.update` on an action, which its named owner holds.

| Route | Who | What it does |
| --- | --- | --- |
| `GET /api/governance/actions` | signed in | Every action of the bodies whose meetings the reader manages: open first, overdue first, then by due date, with `needsNewOwner` (X4) |
| `GET /api/governance/actions/mine` | signed in | Your actions: open ones owned by the reader or by a post they hold today (X1) |
| `POST /api/governance/actions` | `meeting.manage` on the body | A new action; its owner, or every holder of the owning post, is told |
| `PATCH /api/governance/actions/[id]` | `meeting.manage` | Reword, re-date or give an open action a new owner, who is told; a new date may be reminded of again |
| `POST /api/governance/actions/[id]/close` | the owner, a holder of the owning post, or a manager | X2: done or dropped with an optional note, once, by a conditional write |

A meeting's page now carries the actions raised at it and the body's open actions for "Matters
arising", for the body's members and managers only (an action may come from a reserved item). The
minutes draft lists the meeting's actions.

The task `governance.action-reminders` (08:00) sends each action one reminder per due date, inside
`actions.reminder`, then one overdue digest a person a day; both are marked on the action
(`reminded_for`, `overdue_told_on`) by conditional writes. Events `governance.action.assigned` and
`governance.action.closed`, webhook-eligible, carry no words. Notifications
`governance.action-assigned`, `governance.action-reminder` and `governance.actions-overdue`. The
handover section `governance.actions` ("Open actions") gives a post's open and overdue counts and a
link, never the words. `openActions({ ownerAccountId })` is exported from `#modules/governance` for
an account home card.

## Meeting screens (screens, "Meeting"; GV-23, GV-29)

**Meetings** in the console (`/console/governance/meetings`, under Governance for whoever holds
`governance.meeting.view`) lists the coming meetings, soonest first. A past meeting stays up there until
its minutes are approved, so one still to be marked held or minuted is not hidden; minuted and cancelled
meetings sit below a divider, latest first. Each row gives the title, when, the body, the kind when it is not an
ordinary meeting, and the state ("Minutes to write" for a held meeting). **New meeting** shows to
whoever manages a body's meetings: body, kind, title, start and end in the theatre's time, one of the
theatre's spaces or a place in words, and an online link.

**The meeting** (`/console/governance/meetings/[id]`, a record page) gives when, where, the body and
the kind. Its main action follows the state for a manager: **Send agenda** (confirmed first; inside the
notice period it asks why it is late, and the reason heads the email), **Mark as held** from the start
(confirmed, then it goes to the minutes), then **Write minutes**. For a holder sent the agenda it is
**Send apologies** or **Withdraw apologies** until the start. When nothing else is asked of the reader
and the meeting has an online link, the main action is **Join online** (in the menu otherwise) until the
meeting is over or cancelled. The menu has Edit details and Cancel meeting (with a reason) until it is held. Tabs:

- **Agenda:** the items in order with their presenters, "Members only" on a reserved item, and the
  body's open actions from other meetings under "Matters arising", each overdue one saying so (an action
  raised at this meeting is under Actions, not arising from it). A manager adds and changes items in a side sheet, removes
  them (confirmed), and reorders them by dragging the handle, its arrow keys, or Move up and Move down
  in the row's menu.
- **Attendance** (managers): everyone sent the agenda and anyone added since. From the start each person
  is marked Present, Apologies, Absent or Not recorded, and the quorum line counts the body's holders
  present against the body's quorum. Someone not sent the agenda is added by name; they count towards
  the quorum only if they hold a post of the body that day.
- **Minutes** (members and managers): the link to the minutes document, opened when the meeting is
  marked held, and for a manager **Download a draft** (the Markdown draft as a file).
- **Actions** (members and managers): the actions raised at the meeting, marked overdue or "Needs a new
  owner". A manager adds an action (words, one owner, a due date, the item it came from), edits an open
  one, marks it done or drops it (confirmed).

`GET /api/governance/meetings/options?bodyId=` (`meeting.manage` on the body) gives the forms their
choices: the body's live posts and the theatre's live spaces, or people found by name with `q`. A
meeting now carries `started` and `past`, said by the server's clock, and a manager's draft carries
`notice` (`{ late, days }`), so the screen asks for a late reason before sending rather than after a
refusal. `access.member` says whether the reader sees reserved business.

`tests/e2e/governance-meetings.spec.ts` opens New meeting, adds a members-only item and sends the agenda
as a manager, sends apologies as a holder, and gives an action to a post, with axe on each screen.

**Not yet:** recording attendance and marking held in the browser test (they need the clock moved past
the start).

## Your meetings, Your actions and the actions list (GV-23.3, GV-29.4)

**Your meetings** (`/account/meetings`, on My account once a coming meeting's agenda has reached the
person) lists every meeting they were sent the agenda of or were added to, through any account merged
with theirs: coming ones first with their own attendance, past and cancelled ones below a divider.
Until a meeting starts each row offers Send apologies or Withdraw apologies; every coming row opens the
meeting's page (its agenda), offers its online link when it has one, and a link to add it to a calendar (the same signed `.ics` link the agenda email carries).
`GET /api/governance/meetings/mine` answers it.

**Your actions** (`/account/actions`, on My account while the person has an open action) lists the open
actions that are theirs or a post's they hold today, overdue first, each marked done or dropped
(confirmed) from its menu.

**Actions** in the console (`/console/governance/actions`, for whoever runs a body's meetings) lists
every action of those bodies, narrowed by body, open ones first and done and dropped ones below a
divider. An open action is edited or closed from its menu; **New action** adds one, not tied to a meeting,
for the body the list is narrowed to (or the only one). Narrowed to "All bodies" with more than one, the
window asks for the body first; changing it clears the post chosen as owner.

The counts `governance.my-meetings` (coming meetings whose agenda is out), `governance.my-actions` (open
actions) and `governance.committee-home` (both) decide whether My account shows the two entries and
whether the members' home shows the card `governance.committee`: the next meeting, the number of open
actions and how many are overdue, with links to both pages.

## Office as a requirement (GV-17)

Two `core.requirement` sources, written once in `server/office-requirement.ts`:

- `governance.member-of:<body id>`, labelled "Is on the Committee", met by a term in office on any post
  of the body;
- `governance.post-holder:<post id>`, labelled "Holds the post Treasurer", met by a term in office of the post.

Each is met on every day of a term in office, in the theatre's dates, for the instant the host asks
about (a rota asks about the night of the shift), through any account merged with the holder's. A
person who is not in office is told "This is for the Committee." (or "the Treasurer"); someone signed
out is also asked to sign in. The picker leaves archived bodies and posts out, but a stored reference to
one is still named and still answered by its terms. A body or post that no longer exists answers
unavailable, so the host's `whenUnavailable` decides. Neither source needs an ability to ask about
someone else, as a rota must.

Any module that offers every switched-on source (Front of house's duties, Training's routes, Box office's
prices) now offers office too, so a duty manager's shift can require "Is on the Committee".

**The post form** gains **Holders must**, a searchable multiple choice of every switched-on source's
options except seat-booking schemes (`GET /api/governance/requirement-options`, for
`governance.post.manage`). The requirements are checked when a term is recorded (T2), and the post page's
summary lists them. A stored requirement no longer offered stays selected and reads "A requirement no
longer offered".


## Health checks, home cards and figures (GV-20)

**Health** gains four checks beside "Minutes not written", each a warning with a link to put it right:

- **Committee page may be out of date** (`governance.committee-out-of-date`) names the listed bodies with no term of the new committee year once the grace has passed (the public notice's rule, GV-05.3, so it is quiet while that notice is switched off).
- **Empty seats** (`governance.posts-vacant`): posts of live bodies with fewer holders in office today than seats.
- **Lapsed documents** (`governance.documents-lapsed`): documents in force past their review date. Retired documents and drafts never count.
- **Holders who no longer meet a requirement** (`governance.holders-unmet`): one line per holder and post, asked through `core.requirement` today. The holder keeps the term; staff decide. The check asks as whoever opens the overview, so a holder that person may not ask about (a source's `checkAbility`, such as Membership's card check) is left out of the count rather than counted as not meeting it.

**Setup step** on "Get your theatre ready": `governance.bodies` ("Set up who runs your theatre", optional, `/console/governance`), done once a body that is not archived has a post that is not archived.

**Home cards** on the console home, each absent while its count is nought:

- "Your handover" (`governance.handover`, for `governance.handover.write`): packs still open for their outgoing holder, and packs marked ready for someone holding a term of the post from the pack's year.
- "Documents due" (`governance.documents-due`, for `governance.document.view`): the person's documents, named or owned by a post they hold today, that are lapsed or within `governance.documents.due-warning`.
- "Feedback waiting" (`governance.feedback`, for `governance.feedback.triage`): new reports.
- "Overdue actions" (`governance.actions-overdue`, for `governance.meeting.manage`): open actions past their due date in the bodies whose meetings the person runs.

**Figures** on `core.measure`, all `level`:

- `governance.documents-overdue`, documents due for review: inside the warning, not yet lapsed;
- `governance.documents-lapsed`;
- `governance.feedback-open`: new, acknowledged or forwarded;
- `governance.posts-vacant`.

The two document figures break down by `governance.document-kind`.

**Deviations.**

- **Figures answer for today only.** Past states of terms, documents and reports are not kept, so a figure answers only for a period that reaches today, with today's level, and answers `unsupported` for an earlier period or for any scope. For the same reason `governance.posts-vacant` has no `committee-year` breakdown.
- **"Your handover" is on the console home**, beside the handover pages, for whoever writes a pack. The incoming holder, who may hold nothing in the console, also gets a members' home card for a pack ready to receive (see Handover).

## Documents on other modules' records (GV-15, GV-16)

A module declares a kind on `governance.document-kind` with `attachesTo` a record type. Governance
then gives that record type:

- **A Documents tab** (`core.record-tab` `governance.production-documents`, for `core.production.view`). It lists the record's documents, most urgent first, each opening its page, and offers **New <kind>** for each kind the reader may file there: document managers, or those holding the kind's `createAbility` on the record. The document form, opened from the tab, files that kind against the record. Its owner picker answers there for whoever may file a kind (`GET /api/governance/documents/owners?recordType&recordId`).
- **A readiness line** (`core.record-check` `governance.production-documents`) when any kind attaching to the type is `required`. It reads "In force: Risk assessment", links to the tab, and is done while each required kind has a version in force (current or review due). It is `needed`; whether publishing stops for it remains the record owner's rule.
- **Reading through the record.** A new fact, `governance.record-viewer`, holds for whoever may view the record a document is attached to. By default it gives `governance.document.view`, so the tab, the document's page and its files open to them, as the screens promise ("whoever may view the record").

**A kind whose module is off (GV-15)** is not offered and refuses new documents (D1, already). Its documents leave the record's tab and readiness, and stay in the register for managers, readable, with nothing that can be done to them. Their page names the kind as "A kind from a module that is switched off".

**Deviations.**

- **Record types are listed in Governance** (`ATTACHABLE` in `server/register/attached.ts`), because a tab and a check are declared per record type. Only `core.production` is listed. A kind that attaches to any other type needs its type added there, with the ability that views it and its page's address.
- **One readiness line for all required kinds of a record type**, naming them all, rather than one line per kind. A check contributes one line.

The integration tests use the fixture module `staging` (`tests/fixtures/modules/staging`). Its required risk assessment keeps the tests independent of Productions, which declares its own `productions.risk-assessment`.

## Policies tracked in the register (GV-21)

When the kind is Policy, the document form offers **Follows a policy page**, a choice of the site's
policy pages (`GET /api/governance/documents/policies`, for `governance.document.manage`). A document
that follows a page:

- **starts with the page as it reads now as version 1.** Its versions point at `core_policy_versions` rows instead of files, so it takes no upload (`governance.document.follows-policy`);
- **records what was reviewed.** Signing a version off records that the theatre reviewed that version of the page, through the version's `policy_version_id`;
- **gains a new version when the page changes.** The daily `governance.document-reviews` task first catches each document up with its page. When the page has come to read differently (its wording, a setting it quotes or the modules that are on), the task adds a version noted "The policy page's wording changed." That version is the latest and waits for sign-off. The version in force stays in force, and its review date is unchanged.

The document's page shows each version as "Policy page version 3", and Open goes to that version of
the public page (`/policies/<id>/versions/<n>`). Only the kind Policy may follow a page
(`governance.document.not-a-policy`), and only a page that exists (`governance.document.no-policy`).

Core now also exports `listPolicies` from its services.

## Elections start terms (GV-18)

Governance contributes kind `governance.post` to Elections' `elections.subject` point
(`server/contributions/elections.subject/post.ts`), so the module now `uses: ['elections']`.

- **What it offers.** Live posts marked electable, labelled "Post, Body"; a post's seats, its own requirements as the contest's candidate rules, and `nextTerm` as the default term. The subject links to the post's console page.
- **Applying.** Each winner, in order of election, gets a term through `recordTerm`: capacity elected, the contest's term dates or else `nextTerm`, source `elections.contest:<id>`, recorded by the returning officer (or whoever applies the result later). T1 and T2 hold as for any term, and the own-record check does not apply, since nobody is recording their own term by hand.
- **A clash.** `governance.term.seats-full` is reworded to name the winner as well as the holders in the way ("Sam Winner cannot take a seat as Secretary. Secretary has no seat free for those dates: Pat Holder."), with the remedy to end that term and declare again. Elections tries this at declaration, so the clash refuses there.
- **The audit detail.** A term's audit `source` is now the reference split into its parts (`['elections.contest', '<id>']`), since audit detail values are tokens.

## Committees in Availability (part 5, AV-29)

Governance now also `uses: ['availability']` and contributes, without importing Availability's types
(a soft dependency talks through points only):

- **`availability.group` `governance.body`** (`server/contributions/availability.group/body.ts`): each live body is a group of its post holders today, planned for by those holders.
- **`availability.target` `governance.meeting`** (`server/contributions/availability.target/meeting.ts`): a time found for one body becomes a draft meeting of it (`createMeeting`, kind ordinary) for those who may run its meetings, and it replaces Availability's own arranged meeting for body groups (Availability's F9). The agenda's list comes from the body's holders when it is sent, as for any meeting. Busy time is written by Governance's own `core.person-busy` contribution, as before.


## Committee audiences (GV-19), 30 November 2026

Governance contributes two sources to Communications' `communications.audience-source`, and lists Communications under `uses`:

- `governance.body-members` ("Everyone on a committee"), with a `body` parameter: everyone holding a term of any post of the body in office today.
- `governance.post-holders` ("Whoever holds a post"), with a `post` parameter: that post's holders in office today.

Both are on the members' side, send no notices of their own, and need `governance.term.view` on the body (for a post, through its body). Holders are read from the terms as the facts read them, merged accounts counted once; `includes` asks the terms for one account directly.

- **Deviation.** A committee is small, so holders are paged from a list held in memory, in id order, rather than read by a subquery per page. Communications is a soft dependency, so the source's contract is typed in `server/audiences.ts`.

`tests/integration/audiences.test.ts` covers both sources and a term that has ended.

## Privacy notice lines, 1 December 2026

Governance contributes two lines to `core.privacy-record`, so the privacy notice's "what we hold" table names them (data model, "Privacy record"): the public committee listing (the name, photo and line shown with a role; basis the holder's agreement; kept while they hold the role and agree to be shown) and feedback reports (basis legitimate interests; kept for `governance.feedback.keep-for`). That setting is now public and quotable, so the notice shows its live value. `tests/integration/feedback.test.ts` reads both lines from the notice's table.

## Names checked against the build, 1 December 2026

From the documentation correctness pass; parts 5 and 6 were corrected to match.

- **No `governance.check-holders` task and no `governance.terms.check-requirements` setting.** Holders who no longer meet a post's requirements are found when the health check `governance.holders-unmet` runs (above), which cannot be switched off.
- **GV-30, reporting bugs upstream, is not built.** The setting `governance.feedback.upstream`, the queue consumer and the reporter's tick box wait for Matt's decision on how reports should reach the project (1 December 2026); until then nothing leaves the theatre's own feedback queue.

## UI/UX pass 3 proposals, 6 December 2026

- **Committee names who takes over next.** Each post row in `GET /api/governance/committee` carries
  `incoming`: terms of the post starting after today and not ended before they begin, soonest first,
  each `{ termId, name, startsOn }`. Committee shows them under the holders: "Then: Ellie Marsh from
  1 Jan 2027".
- **"Name hidden" only by choice.** A holder carries `hidden`, true only where the holder answered
  and chose not to be named. Under the default listing choice ("ask"), a holder who has not answered
  is no longer marked. `currentTerms` (services) gains `answered`.
- **"Not listed" under the "hidden" default (ruling 16, 10 December 2026).** A holder also carries
  `notListed`, true where they have not answered and `governance.committee.listing-default` is
  "hidden", so they are never asked and the public page names nobody. Committee marks such a post
  "Not listed" (after Vacant and Name hidden), so the badge still tells staff what the public sees.
- **A body's settings are a side panel on Committee.** "Settings" on a body's section opens it (for
  `governance.body.manage`): posts, free seats, whether the public page shows it, Edit body, and
  Archive or Restore (archiving offers Undo). The committee route answers `archived` (archived
  bodies, for whoever manages bodies, else empty); they fold below an "Archived bodies" divider and
  open the same panel. The Body page is removed: `/console/governance/bodies/**` redirects to
  Committee, the body's record link and the Post page's trail open `/console/governance?body=<id>`.
  `GET /api/governance/bodies/:id` is unchanged.
- **Minutes waiting for approval.** `GET /api/governance/meetings/:id` answers `minutes` for members
  and managers once minutes are opened: `{ latest, waiting, maySignOff }`. The Minutes tab says
  "Waiting for approval" with the version once one is uploaded and not yet signed off, and offers
  "Sign off the minutes" (confirmed) to whoever may sign them off.
- **Your posts lists a pack from the moment it opens.** `GET /api/governance/mine` answers
  `handovers` in every state, so the incoming holder sees a pack "Being written" and can start
  reading. The members' home card still counts ready packs only.
- **One documents list in a handover pack.** While a pack is open it shows the post's documents
  live and leaves out the frozen "Documents this post owns" section; once ready, `documents` is
  empty and only the frozen section shows.
- **A note when closing a feedback report.** Mark done and Dismiss now confirm in a dialog with an
  optional note, sent as the triage route's existing `note`.
