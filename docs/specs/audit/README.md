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
| What | The first audit entry naming a record ("Changed: Production Hamlet"), how many more, and the ability used |
| When | Date and time in the theatre's time zone |
| Allowed by | What let the actor do it: their role, a direct grant, being the owner, their own record |

Filters: person (a lookup), module, done by (someone on the site, background job, follow-on job,
scheduled task) and date, with views Everything, By people and In the background. Search matches the
route, job or ability behind a change. Export is offered to holders of `audit.log.export`.

**One change** (`/admin/audit/<id>`, the record type `core.change`). Who, when, module, what did it,
the ability and what allowed it; each audit entry with its record (a link where the record's module
contributes a `core.record-resolver`) and its detail; the tables written with what was done to each;
the chain of changes that led to it (up to ten, nearest first), and the background work it caused.

Nothing on either screen can be edited. Every read is itself recorded, since `core.audit.view` is
audited on read.

## Routes

| Route | Ability | Answers |
| --- | --- | --- |
| `GET /api/audit/activity` | `core.audit.view` | `{ rows, total, dropped, ignoredWords, searchTooShort }` for the list's address |
| `GET /api/audit/activity/<id>` | `core.audit.view` | `{ change, causes, caused }`; 404 for an unknown id |
| `GET /api/audit/people` | `core.audit.view` | The person filter's lookup: `?q=` searches, `?ids=` names |
| `GET /api/audit/options` | `core.audit.view` | The modules to filter by, and whether the viewer may export |
| `GET /api/audit/export` | `audit.log.export` | CSV of the rows the address selects, one line per audit entry, times in UTC; refused above 10,000 changes |

## Abilities

| Ability | Risk | Notes |
| --- | --- | --- |
| `core.audit.view` | privileged, `audit: 'read'` | Core's; shared with the settings history |
| `audit.log.export` | privileged, `fresh: false`, `audit: 'read'` | This module's; replaces the `core.audit.export` foundations first named. The holder also needs `core.audit.view` to reach the screen |

## Building it

Six slices, each its own pull request:

1. The kit records every change in a unit record (U10).
2. The ratchet: CI fails on a route, job, listener or task that changes something with no audit entry, unless `audit-baseline.json` lists it; the list only shrinks.
3. This module: the screens, the export and the ability.
4. Who a change was about (`subject_account_id`) and which fields changed (`unit.change()`, values only for internal columns).
5. Refused attempts recorded, the retention sweep, and the audit in a person's data export.
6. Burning down the baseline.

## Tests

`layers/audit/tests/integration/audit-log.test.ts`: the list's columns, order, filters, views and
search; refusal without `core.audit.view`; each read recorded; one change with its causes and what it
caused; the person lookup; the export's lines and its ability.
