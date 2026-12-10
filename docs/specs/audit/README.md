# Audit log

The `audit` module is where people read the record of every change made on the site. It cannot be
switched off (`switchable: false`) and is listed on Admin > Modules like any other module.

The recording is not the module's: the kit writes a unit record (`core_audit_units`, rule U10 in
[foundations part 5](../foundations/05-states-and-rules.md)) for every unit of work that writes a
tracked table, and modules write `core_audit` entries saying what a change meant. Both tables are
core's and stay core's. This module owns the screens, the export and its ability.

Matt approved the design on 28 November 2026 ("Approve, as its own module"): every change, sign-in,
sensitive read, export and refused attempt at a change is recorded, ordinary reads and page views are
not; the Owner and administrators see the whole log and everyone else uses a record's history panel;
personal fields' old values are never stored; entries are kept for seven years (`core.retention.audit`).

## Screens

**Admin > Audit log** (`/admin/audit`, needs `core.audit.view`). A declared list (`audit.activity`),
one row per change, newest first:

| Column | Shows |
| --- | --- |
| Who | The person, or the kind of actor (background work, the system, setup, a visitor) |
| What | The first audit entry naming a record ("Changed production: Hamlet"), how many more, and the ability used |
| When | Date and time in the theatre's time zone |
| Allowed by | What let the actor do it: their role, a direct grant, being the owner, their own record; a refused attempt shows a red Refused badge |

Filters: person (a lookup), module, done by (someone on the site, background job, follow-on job,
scheduled task) and date, with views By people (the one it opens on, since background work echoes each
person's change several times), Everything, In the background and Refused. Search matches the
route, job or ability behind a change. Export is offered to holders of `audit.log.export`, and asks for a
fresh sign-in first, although it only reads (Matt, 10 December 2026: a file of the log leaves the site).

**One change** (`/admin/audit/<id>`, the record type `core.change`). Who, when, module, what did it,
the ability and what allowed it; each audit entry with its record (a link where the record's module
contributes a `core.record-resolver`) and its detail; the tables written with what was done to each ("Nothing was written" when none, as for a refusal);
the chain of changes that led to it (up to ten, nearest first), and the background work it caused.

**A person's Activity** (the Activity tab on a person's console page, `core.record-tab`, needs
`core.audit.view`). The latest 50 audit entries the person made or that were about them, newest
first: what was done to which record and which fields changed, who did it ("They did this" for their
own) and when. Each opens its change where the change left a unit record (a read or a sign-in writes
no tracked table, so leaves none). "Open in the audit log" shows the log filtered to them. Merged
accounts count as one.

**Which fields changed.** Each entry that recorded a change lists its fields in words ("Changed
venue: New Hall (name and state from active to archived)") on the change page, and the record's
history panel says "Changed name and state". A module names a field with
`<module>.history-fields.<field>`; otherwise the field's code is put into words ("starts at").

**Kinds of record.** An entry names its record's kind as its module names it,
`<module>.records.<kind>`, singular and in sentence case ("Saved copy", "Gift Aid claim"); a module
may name any kind it declares, and every module names all of its own. Inside the sentence the kind
is lower-cased unless it holds a name ("Changed saved copy: …", "Added Gift Aid claim: …"). A kind
its module does not name is shown from its code.

Nothing on any of these screens can be edited. Every read is itself recorded, since `core.audit.view` is
audited on read.

## Routes

| Route | Ability | Answers |
| --- | --- | --- |
| `GET /api/audit/activity` | `core.audit.view` | `{ rows, total, dropped, ignoredWords, searchTooShort }` for the list's address |
| `GET /api/audit/activity/<id>` | `core.audit.view` | `{ change, causes, caused }`; 404 for an unknown id |
| `GET /api/audit/people` | `core.audit.view` | The person filter's lookup: `?q=` searches, `?ids=` names |
| `GET /api/audit/options` | `core.audit.view` | The modules to filter by, and whether the viewer may export |
| `GET /api/audit/accounts/<id>` | `core.audit.view`, record `core.account` | `{ entries }`: the person's Activity, at most 50 |
| `GET /api/audit/export` | `audit.log.export`, fresh sign-in | CSV of the rows the address selects, one line per audit entry, times in UTC; refused above 10,000 changes |

## Abilities

| Ability | Risk | Notes |
| --- | --- | --- |
| `core.audit.view` | privileged, `audit: 'read'` | Core's; shared with the settings history |
| `audit.log.export` | privileged, `fresh: false`, `audit: 'read'` | This module's; its route declares `fresh: true`, so exporting asks for a fresh sign-in; replaces the `core.audit.export` foundations first named. The holder also needs `core.audit.view` to reach the screen |

## What the kit records

An audit entry (`unit.audit()`) may say two things more than its action, record and detail:

- `subject`: the account whose data the entry is about, such as an order's buyer. An entry on a
  `core.account` record is about that account without saying so. Kept in
  `core_audit.subject_account_id`, a plain internal column rather than a `col.account`, because a
  subject column would let erasing that person anonymise whoever acted on them.
- `change: { table, before, after }`: the row before and after an update, keyed by field or by SQL
  column. The kit compares the fields `after` names and keeps, in `core_audit.changes`, each field
  that moved; the old and new values only for an internal, unencrypted column whose values are
  short codes, numbers or flags. A personal, public or free-text value is never kept, old or new.
  `updatedAt` is left out. A module that listed changed fields in its detail (`detail.fields`)
  still shows them in the history panel, without values.

### Bookkeeping that is not an action

A table whose rows are the kit's own bookkeeping says so with `audit: { housekeeping: '<why>' }` in
`defineTable`, and writes to it need no audit entry. That is kept to tables that are themselves a
log, or that hold nothing anyone chose to do:

- The outbox: `core_notifications`, `core_notification_deliveries`, `core_inbox_items` (with
  whether a person has read their copy) and `core_webhook_deliveries`. They record what was sent to
  whom; the action that sent a message is audited where it happens.
- One-use secrets: `core_passkey_challenges` and `core_account_tokens`. The sign-in or change a
  token leads to is audited.
- Logs of the outside world: `core_external_calls`, `payments_webhook_events` and
  `core_email_events_set_aside`. The payment or delivery change an event makes is audited.
- `core_policy_versions`, the text of each policy as first seen.
- `availability_imported_blocks`, the busy times copied from a calendar outside the site and read
  again on a schedule. Connecting, changing, refreshing and disconnecting the calendar are audited.

Everything else is tracked. Some changes have no record of their own: a sweep audits against
`['core.task', '<task>']`, and a key against `['core.credential', '<name>']`.

A module that keeps its own history of a record writes the audit entry beside it: each row of a
room booking's history (`spaces_booking_events`) has one, and every change to a person's availability
is audited on their `core.account` with the dates it touched.

## Refused attempts

When a signed-in person asks for something their abilities do not allow, the route's check records
the attempt before refusing it: a unit record and an entry with the action `refuse`, the ability
asked for, `allowed_by` `refused`, the refusal's code in the detail, and the record when its id looks
like an id (an address can hold anything, so anything else is left out). A visitor who is not signed
in is not recorded; that is the rate limit's work. The log's view **Refused** and its **Allowed by**
filter show them, headed "Refused: <what they asked for>", and the change's page carries a Refused status badge.

## In a person's download

A person's data download (ID-15) already holds what they did, in full, through the audit tables'
actor columns. It also holds `records/core/done-to-your-records.json`: every entry about them (their
account, or naming them as its subject) made by someone else, with when, what, which record, the
ability and what allowed it, and who did it only as a kind ("another person", background work, the
system), never by name.

## Keeping it

Audit entries and unit records are kept for `core.retention.audit` (seven years; at least one, at
most ten). The daily task `core.sweep-audit` (04:15) deletes the older ones, at most 10,000 of each
a night, and records that it ran. Both tables stay append-only: their delete triggers refuse any row
younger than one year, the setting's least, so neither a wrong setting nor a stray statement can
empty the trail. Readers that look for an old entry (an access share already offered, a merge's
undo) see only what is still kept.

## Building it

Six slices, each its own pull request:

1. The kit records every change in a unit record (U10).
2. The ratchet: CI fails on a route, job, listener or task that changes something with no audit entry, unless `audit-baseline.json` lists it; the list only shrinks.
3. This module: the screens, the export and the ability.
4. Who a change was about (`subject_account_id`) and which fields changed (`unit.audit({ change })`, values only for internal columns), with the Activity tab and the history panel.
5. The retention sweep (5a), then refused attempts recorded and the audit in a person's data export (5b).
6. Burning down the baseline, in four parts (6a to 6d), until `audit-baseline.json` listed nothing.
7. What the ratchet cannot see (9 December 2026): every changing source no test reaches is listed under `unreached`, a list that only shrinks, so an untested route cannot escape the audit check unnoticed ([kit README](../../kit/README.md), "The audit ratchet").

## Tests

`layers/audit/tests/integration/audit-history.test.ts`: changed fields with values only for internal
columns, never a personal value; rows keyed by SQL column; the history panel's fields; an entry's
subject, taken or named; a person's Activity, by and about them, refused without `core.audit.view`
and itself recorded.

`layers/audit/tests/integration/audit-log.test.ts`: the list's columns, order, filters, views and
search; refusal without `core.audit.view`; each read recorded; one change with its causes and what it
caused; the person lookup; the export's lines and its ability.

`layers/audit/tests/integration/audit-refusals.test.ts`: a refused attempt recorded with its ability,
code and unit record; none for a visitor; the Refused view; and the download's entries about the
person, by others, naming no one.

`tests/integration/audit-sweep.test.ts`: the sweep deletes entries and unit records older than the
setting and keeps the rest, follows a change to the setting, records that it ran, and the triggers
refuse to delete a row younger than the floor.
