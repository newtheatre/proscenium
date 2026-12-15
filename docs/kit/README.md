# The kit

Every module is built with the kit in `layers/core/kit`, imported as `#kit`. It turns a module's
declarations into a running system and enforces the Foundations specification's rules, so a module
cannot forget a permission check, half-write a change, or run a job twice.

## A module

A module is a folder in `layers/` (upstream) or `site/layers/x-<name>/` (a theatre's own) holding:

```
module.ts                     The manifest: defineModule({ id, manifest: 1, since, ... })
server/db/schema.ts           Tables, with defineTable and col.*
server/api/<id>/...           Routes, each written with defineRoute
server/listeners/<name>.ts    One per entry in events.listens
server/jobs/<name>.ts         One per job (the part of the name after the module)
server/tasks/<name>.ts        One per task
server/calls/<name>.ts        One per external call: defineCall({ outcome, reconcile })
server/services.ts            What other modules may import as #modules/<id>
i18n/en-GB.json               Labels and help for everything declared
```

`bun install` (or `bun run generate`) reads every manifest and writes `.generated/`: the registry,
the bundled migrations and the types that make `useSetting('x')`, `enqueue('x')` and a route's
`ability` type errors for undeclared names. A manifest mistake fails with the file and the field.

## Tables

```ts
export const items = defineTable('lost_property_items', {
  id: col.id(),
  description: col.freeText(text('description')),
  finder: col.account('finder_id', { role: 'subject' }),
  foundAt: col.timestamp('found_at').notNull(),
}, { id: 'lpi', realm: 'operational' })
```

Every column has a data class (`public`, `internal`, `personal`, `freeText`, `special`); a column
without one fails the build. A column limited to set values (`text(..., { enum })`) cannot be anonymised
or redacted, because the placeholder is not one of its values and its check would stop the whole
erasure: declare it with `{ erase: 'clear' }`. Ids are `<prefix>_<26 characters>`, sorted by creation time unless
`random: true`. `appendOnly: true` adds database triggers that refuse updates and deletes, except
erasure writing its placeholder. `appendOnly: { except: ['state'] }` does the same but lets the named
columns change: a versioned row whose only moving part is its state (Companies' agreements).
`sweptAfter: { column: 'at', floor: '365d' }` lets the retention sweep of an append-only table with a
retention setting delete rows, but only those whose timestamp is older than `floor` (the least the
setting allows): the delete trigger refuses anything younger, and `db:generate` remakes a table's
triggers when they change. The audit trail is swept this way. A realm is `audience`, `members`, `operational` or `system` (the
platform's own tables). An account subject column that may be empty needs
`subject: { account: 'account_id', unlinked: 'staff' }`: staff reach the rows it cannot link by
search. `col.internal()` and `col.personal()` take `encrypted: true`, sealed with the one core key as
`col.special()` always is. A table of the kit's own bookkeeping says
`audit: { housekeeping: '<why>' }`; every other table is tracked, so a unit writing it leaves a unit record.

A table whose rows must not be dateable, such as a secret ballot, says `timestamps: false`: it may
hold no `createdAt`, `updatedAt`, `timestamp` or `localDate` column, needs `random: true` (a
time-sorted id dates its row) and has no retention. `withoutRowid: true` makes it `WITHOUT ROWID`,
so SQLite stores rows in primary key order rather than the order they were written; the table
needs a primary key and cannot be searched. Drizzle Kit cannot write the clause, so
`db:generate` adds it, and the conformance check fails a migration that makes the table without
it (R3-23). After changing a table run `bun run db:generate -- --name <what>`;
the conformance check fails while the code and the migrations disagree.

**A migration must work on a database that holds rows.** D1 keeps foreign keys on and cannot switch
them off (`PRAGMA foreign_keys=OFF` in a migration does nothing, and deferring them only moves the
failure to the commit), so Drizzle Kit's table rebuild (`__new_<table>`, copy, `DROP`, rename) fails
as soon as another table has a row that refers to the rebuilt one. Change such a table by adding
columns, or enforce a new rule with a trigger; if it must be rebuilt, rebuild its children in the
same migration. `tests/integration/migrations-upgrade.test.ts` proves this for every migration: it
applies them one at a time to a second local D1, fills every table with rows that pass its CHECKs and
foreign keys before the next one runs (`tests/integration/seed-tables.ts`), and fails when a
migration errors, a table loses rows or a reference is left dangling. A table whose insert trigger
wants a life cycle the seeder cannot walk takes its rows with that trigger lifted; one whose CHECKs
the seeder cannot satisfy is given values through `pinned`.

Until the first release the migrations were squashed into one baseline per journal on 19 November
2026 (`migrations/…_baseline`, `tests/fixtures/migrations/…_baseline`). Drizzle Kit wrote the
tables; the life-cycle and counter triggers it cannot write, and the `none` tax code, follow at the
end of the upstream baseline, carried over by hand. The unused `core_productions.age_guidance`
column was dropped. A database made from the old migrations does not upgrade to the baseline: it
is reset (every table dropped, or a new D1 database bound) and migrated afresh. Once a release is
tagged, migrations are never squashed again.

### Accounts, the account scope and merges

`col.account(name, { role, onMerge })` refers to an account. `onMerge` is `alias` when left out: the
column keeps the id it was written with and reads follow the merge. `move` (the stored id must be
the survivor's: a unique rule, or the person's own living record) needs a one-line `reason`;
`handler` leaves the column to the module's merge handler. Actor columns, and every account
column in an append-only table, are alias.
`detachable: true` on a subject column of an append-only table lets the table's retention sweep
move a row to `ANONYMOUS_ACCOUNT` (`#kit/db`), the one account that rows detached from their person
belong to; the update trigger lets that one value through. The account has no row in
`core_accounts`, so counts and history still add up (Training's records, sign-offs and places).
It is no person: a screen that lists accounts names it with `useAccountName()` ("Former member
(anonymised)", `core.people.former-member`), gives it no link (`pageOf` answers nothing, and a
`PageList` row whose `row-to` answers nothing is not a link), and a list that keeps one row per
person keeps each of its rows apart, since each was someone else's. A person search never finds it.
The id and `isAnonymousAccount()` live in `layers/core/shared/anonymous-account.ts` for app and server.

Because a merge leaves most columns alone and moves the rest in stages, every read by account,
and every count or claim condition, goes through the account scope, all from `#kit`:

- `inAccountScope(column, account)`: the condition `column IN (the scope)`, for reads, updates,
  counts, claim conditions and inside a set-wise `INSERT ... SELECT`.
- `accountScope(account)`: the subquery itself, the survivor and every account merged into it.
  `account` is an id (a survivor's or a merged-away one) or an SQL expression, such as a
  `json_each` value, so a set works it out row by row; the survivor is resolved inside the
  statement, so a unit needs no read first.
- `accountScopeIds(accountId)`: the ids, survivor first, for display, logs and tests only.
- `exactAccount(column, accountId)`: `column = accountId`, the one escape, for identity's own
  tables and the merge job; anywhere else the line ends `// exact-account: <why>`.
- `canonicalAccount(id)` (core's services) resolves a stored id to its survivor.

`bun run check:conformance` refuses `eq`, `inArray` or raw SQL that compares an account column to a
value outside identity's code. Erasure matches the person's rows through the scope.

A module with `onMerge: 'handler'` columns supplies a `MergeHandler`: `merge(unit, { mergeId,
survivorId, mergedAccountId })` fits one unit, is safe to run twice, may answer `NOT_YET`, and lists
every row it changes with `recordMergeItems(unit, { mergeId, table, column, mergedAccountId, action })`
before changing it. `action` is `moved`, `ended` or `set-aside`; a set-aside row also says what the
close of the undo window does with it, `onClose: 'delete'` (the default) or `'keep'`. An optional
`undo` puts things back itself and answers `{ notRestored, reason }`. A table with no state of its own to take a row out of use leaves the set-aside rows out of its
reads with `notSetAside(table, rowid)` (`notSetAsideSql` as text): while the merge stands they read as gone,
once it is undone they read again, so such a handler needs no `undo`. `moveAccountColumn` is the
merge job's two statements for one move column: list the rows, then re-point them. Identity owns
the merge job (`core.merge-move`) and its order: within a module, handlers before moves; on undo,
the reverse.

## Routes

```ts
export default defineRoute({
  ability: 'lost-property.items.record',   // or public: true, or 'signed-in'
  rateLimit: 'write',
  idempotent: true,                        // needs an Idempotency-Key header; the same account's repeats replay
  input: z.object({ description: z.string().max(500) }),
}, async (event, { input, actor, unit }) => {
  unit.add(insertStatement).expect(1)
  unit.announce('lost-property.item.recorded', { itemId })
  return { itemId }
})
```

Before the handler runs the kit checks, in order: the module is on (else 404), the rate limit
(429), Turnstile if `protect: 'turnstile'`, the ability (401 or 403), and then the input (422
naming the fields), so a caller without the ability learns nothing about the input. Every refusal has the body `{ code, reason, remedy?, fields?, detail? }`. `detail` holds facts a screen may link to or act on (the id of the record in the way), never prose. The kit commits the unit
of work after the handler returns, with an audit entry when the ability is audited.

A link a route stores is shown to other people as something to open, so limit it to web addresses:
`z.string().url()` alone takes `javascript:` and `data:`. Add `.startsWith('https://')` or
`.regex(/^https?:\/\//i, ...)` on the same line; the conformance check ("Stored links are web
addresses") refuses a `url()` without one.

A route outside `/api/<module>/` (the calendar feed's `/calendar/<token>.ics`) lives in the layer's
`server/routes/` and names its module with `module: '<id>'`, so the same checks run.

A route that takes a file's bytes declares `body: 'binary'`: the kit leaves the body unread for the
handler (`readRawBody(event, false)`) and validates the query against `input` instead. Such a route
cannot be idempotent.

### The site's address

Build an absolute address with `await siteUrl('/tickets/abc')` (or `siteOrigin()`), never from a request
header. It answers from the Worker variable `CORE_SITE_ORIGIN` when set, else the setting
`core.site.origin`, which first-run setup records from the address it ran on. Until either is set, a
route answers from its own request; outside a request it refuses with `core.site.origin-unset`, and a
job that meets that refusal is put back unrun, without spending an attempt. Once an origin is
recorded, a read on any other host is redirected to it (307) and a change there is refused, except the
health probe, a provider's webhook (`/api/<module>/webhooks/...`) and first-run setup. The Health
screen shows whether the address is recorded and when the variable is in force.

### Link tokens

A link that opens one thing without signing in (a ticket, a booking) carries a token made by
`linkTokens.issue()`, which answers `{ token, hash }`. Store the hash and an expiry on the row the link
opens; pass the token once, straight to the notification that sends the link, as a sealed variable.
Look a presented token up by `linkTokens.hash(presented)`. A token is never stored, sealed, logged, or
put in an event, a job's payload or an audit row. A route that takes one in its path declares it,
`tokens: ['token']` for `[token].get.ts`: the kit then writes `[token]` in its place in the log, error
reports and the idempotency record, and refuses an audit row, event or job payload that holds it. The
check refuses `sealSpecial` in a module with no special or encrypted column, and a call that seals a
token. A column declared `encrypted: true` that is not special (a ticket's code kept to show again) is
written with `sealColumn` and read with `openColumn`, the same pair under its own name; the check treats
it as it treats `sealSpecial`.

## Core's services

Any module may import core's services without listing core: `import { notifyAddress } from
'#modules/core'`. In roadmap phase 1 they are:

- `notifyAddress(unit, typeKey, { address, variables, locale?, dedupeKey? })` sends one
  transactional email from inside your job. Declare the type as a contribution to
  `core.notification-type` (wording inline, variables `url` or `text`, `{{ theatre }}` filled by
  core; a phrase your server code builds into a variable comes from your catalogue through
  `wordsFrom(catalogue)` from `#kit`, never an English literal; `siteWords()` looks a key up in every
  module's catalogue, `i18n/en-GB.json` and its parts in `i18n/en-GB/`, for words naming another
  module's keys). It throws on failure, so your job
  retries; nothing is sent until the sending domain is set and verified. In tests, `setMailer(fn)` from `layers/core/server/notifications/mailer.ts`
  records messages instead of sending them.
- `notify(unit, typeKey, { to, variables?, dedupeKey?, senderKey?, subject? })` tells accounts
  something (C-29). `to` is an account id or a set of them, each optionally
  `{ accountId, variables?, dedupeKey?, subject? }`, where a recipient's own `subject` stands in
  for the shared one (a reminder to each member about their own membership). It adds the notifications, their deliveries and inbox
  items to your unit set-wise (a handful of statements up to `core.units.set-rows-limit`), so they
  exist only if your change is saved. Email goes out after the commit from the job
  `core.send-notifications`, at the address `addressesFor` gives for the type's side, and is
  retried with back-off; the inbox item is written at once. A repeat with the same dedupe key for
  the same type and account writes nothing and returns the earlier id. A channel the person
  switched off for an optional type's topic is recorded as suppressed; no address, an address on
  the suppression list or the type's module being off as skipped. Declare `channels: ['email',
  'inbox']` and, for the inbox, `link: '/path/{{ variable }}'`. An optional type with a topic may
  declare `digest: true` when it can wait (not a reminder or a call for cover): for a person who
  takes that topic once a day or once a week, its email is held and goes in their round-up (C-33). The variables are cleared once no
  delivery needs them. A variable of kind `sealed` (a link that signs someone in, say) is kept
  encrypted in its own column, never in the payload, and cleared in the same unit that moves the
  email to a final state, or after seven days at most. A type with a sealed variable is email only;
  declaring one with another channel is refused at start-up. A cleared notification is not re-sent.
  Cloudflare's later reports arrive on the EMAIL_EVENTS queue and are matched by the message id
  `send()` returned: a hard bounce or a complaint marks the delivery Bounced or Complained,
  announces `core.delivery.bounced` or `.complained`, and puts the address on core's suppression
  list, which is what stops the next send (Cloudflare does not, soon enough). The task
  `core.sweep-notifications` frees deliveries stuck in Sending, re-queues lost ones, clears a
  notification's payload once every delivery is finished and any sealed variables left after seven
  days.
- `notifyAddresses(unit, typeKey, { to, variables?, record?, senderKey? })` is the set form of
  `notifyAddress`: `to` is a set of `{ address, variables?, dedupeKey?, locale?, record? }` (a
  `record` of its own over the shared one), written
  set-wise, an address on the suppression list skipped, and a repeated dedupe key answered with the
  earlier notification (`{ sent: false, notificationId }`).
- **Words a person wrote (N1).** A type whose subject and body are written in the site, such as a
  notice, declares `content: '<id>'` in place of `wording`, and its module contributes that id to
  `core.notification-content`: `resolve({ typeKey, payload, accountId, locale })` answers
  `{ subject, body, preheader?, values? }` in the same small Markdown, or null to skip the message.
  Core calls it when each email is sent and when an inbox item is written, so the payload carries
  ids only. A throw is a failed attempt, retried like the mailer's, and the values it adds are plain
  text. The Markdown also draws a paragraph of `---` as a rule and a lone link as a button.
- **A theatre's own wording (C-31).** Every type with `wording` can be reworded in the console
  (Communications > Message wording, `core.template.edit`). A draft is checked at save: a variable
  the type does not declare is refused (`core.template.unknown-variable`). Publishing makes a new
  version in `core_notification_templates`, and every later send uses it, on every channel the type
  has, and records it in the delivery's `template_id` (null for the shipped words). Going back to the
  shipped words is a version too. The theatre edits the locale of `core.locale.language` when the type
  is written in it, else en-GB. A module needs to do nothing: declare the variables your words use
  and they are offered in the editor.
- `emailReachability(accountIds, side)` answers, for each account, null when an email on that
  side would go, or `'no-address'` or `'suppressed'`. `deliveryCounts(record, channel = 'email')`
  counts the deliveries of every notification whose subject is that record, by state.
  `canSendEmail()` says whether the sending domain is set and verified.
- `operatingDayOf(instant)` and `dayBounds(day)`: the theatre's operating day, which rolls over at
  `core.locale.day-start`. A table that stores one contributes to `core.operating-day`, so
  it is recalculated when the time zone or the rollover changes.
- `attachFile(unit, fileId, { slot, ownerType, ownerId })` and `detachFile(unit, fileId)`. Declare
  where your records hold files as contributions to `core.file-slot`; uploads go to
  `POST /api/core/files?slot=<id>&owner=<record id>` and are checked and cleaned by a job.
  A file `detachFile` removed can be put back while `core.files.deleted-retention` lasts with
  `POST /api/core/files/<id>/restore`, for every slot: it needs the slot's ability on the owner,
  comes back as it was (in use or waiting), sets aside the file a one-file slot holds, and refuses a
  file that never passed its check (404) or whose period has passed (410). Offer it as the Undo of
  your module's Remove; a file removed with `discardFiles` has no restore period.
- `discardFiles(unit, { ownerType, owners: { sql, params?, except? }, slot?, id?, unattachedBefore? })`
  removes, in one statement and with no restore period, the files of every owner `owners.sql`
  selects (its parameters numbered from `?1`; with `except`, every owner it does not select, so that
  subquery must never select NULL, or `NOT IN` matches nothing and no file goes). Use it for erasure,
  retention sweeps and a draft's own uploads instead of writing `core_files`; it returns the unit, so
  `.expect(n)` can guard a single file. Unlike `detachFile` it announces no `core.file.deleted` per
  file. The next files sweep takes the bytes.
- `storeFile(unit, { slot, ownerType, ownerId, bytes, mediaType, title?, expiresAt? })` for a file
  your module makes itself, such as a download: it is ready and attached in your unit, with no
  upload check. The kit audits both the pending row it commits first and the attach in your unit. Its slot says `source: 'server'` (and only such a slot may accept `json`, `zip` or
  `csv`); nobody can upload into it. With `expiresAt` the files sweep removes it, bytes and row,
  once that passes, and it is not served after. `storedFileBytes(fileId, { type, id })` gives a
  ready file's bytes back to the module that owns it, for a route that serves the file itself (an
  export it audits). A slot with `access: 'record'` is served only to
  someone your `core.file-access` contribution allows: key it by the owning record type and export
  `{ canRead(actor, record, file) }` (type `FileAccess` from `#modules/core`).
- `csvFile(lines)` from `#kit` writes a CSV: text a spreadsheet would run as a
  formula (starting `=`, `+`, `-`, `@`, a tab or a return) starts with a quote mark, a number (even
  one written as text, such as `-12.50`) is left to add up, and lines end CRLF. Use them for any
  file a person downloads, since names and other text people typed reach it.
- Write services for productions, performances and credits (C-68), each adding to your unit and
  checking no ability (your route checks its own): `createProduction(unit, { title, kind, seasonId?,
  summary?, categoryTermId?, companyName?, runningMinutes?, credits? })` and `createPerformance(unit,
  { productionId, spaceId, startsAt, endsAt?, ..., made? })` make drafts (pass `made` with the
  production's running time when it was made earlier in the same unit; the statement checks it
  exists); `movePerformance(unit, id, { spaceId, startsAt, endsAt })`; `schedulePerformances(unit,
  ids)` answers `{ scheduled, refused: { id, reason }[] }`, reason `space-taken`, `closed`,
  `not-draft` or `started`, and catches drafts that clash with each other; `publishProduction(unit,
  id)` and `publishProductions(unit, ids)` refuse a production that is not ready, as its page does.
  Scheduling and publishing many are one statement each, whatever the count, so a festival-sized plan
  publishes in one unit; `setProductionCompanyName(unit, productionId, name)`; `listCredits(productionId)`,
  `addCredit(unit, { productionId, creditedName, role, sectionTermId, accountId?, visibility? })`,
  `updateCredit(unit, creditId, patch)` (never visibility) and `removeCredit(unit, creditId)`.
- `isSpaceFree(spaceId, from, to, { except? })`: no scheduled performance or blocking closure, and
  nothing another module reports to `core.space-busy`, overlaps the window; `except` leaves out one
  module's own times. A read for showing and for a module's check just before its own write; a core
  write uses the predicate `assertSpaceFree`. A module that takes a space (a room booking, a
  training session, a pencil) contributes to `core.space-busy` a file whose `busy({ spaceIds, from,
  to }, actor)` answers `{ spaceId, kind, from, to, yields, record, label }` items, the label null
  where the reader may not see it (contract in `layers/core/server/points/space-busy.ts`).
- The calendar feed (C-70). A module whose records put a person somewhere at a time (a shift, a
  call, a meeting) contributes to `core.calendar-feed` a file whose `events(accountId, from, to)`
  answers that person's events (contract in `layers/core/server/points/calendar-feed.ts`); the
  `calendar-feed` support module serves them all at one private address each, `/calendar/<token>.ics`,
  writing each UID as `<contribution id>.<key>@<site marker>`. The point is `publicSafe`: each
  contribution lists in `from` the `<table>.<column>` its titles and locations come from, and the
  registry refuses a personal, free-text or special column there, since anyone holding the address
  reads them. `siteMarker()` gives the marker (the host the feed was first served from, kept in
  `core.calendar.site-marker`); `icsFile(name, events)` from `#modules/calendar-feed` writes any
  other calendar file with the same escaping and folding, and `feedSubscribed(accountId)` says whether
  a calendar has fetched the person's current address (a page can then show a link in place of the panel).
- Busy elsewhere (C-66): `personBusy(accountId, from, to)` and `personsBusy(accountIds, from, to)`
  from the support module `person-busy` (require it, import `#modules/person-busy`) merge every
  `core.person-busy` contribution overlapping `[from, to)` into `{ accountId, kind, from, to, firm,
  labelKey, record, source }` rows, sorted by person then time; `source` is the contributing module's
  id, so a caller leaves out its own. Advisory: it warns and decides no write. A module that holds
  people (a shift, a rehearsal call, a stated busy time) contributes a file whose `busy({ accountIds,
  from, to })` answers `PersonBusyItem`s about those accounts only, with a translation key and never
  words (contract in `layers/core/server/points/person-busy.ts`). Core calls it with at most 90
  accounts at a time, drops and logs any row about someone not asked, leaves out a contributor that
  throws, and refuses a window over 400 days. Core's own entry makes a credited person busy for each
  scheduled (firm) or draft timed performance the credit covers, from doors or the start to the end:
  every performance of the production, or only its own for a per-performance or line-up credit. A
  drop-in performance makes nobody busy.
- `getBrand()`: the theatre's name, logos and colour tokens for light and dark.
- Vocabularies, the shared lists of options such as production categories and advisories. Declare
  yours, with its starting terms, as a contribution to `core.vocabulary` (`id` is
  `<module>.<name>`); it is made the first time the module is on, each vocabulary in a unit of its
  own so a new site with every module on stays under the statement limit, and from then on its
  terms are the theatre's. A record stores the term's id in a `col.ref('core_terms')` column, never the label.
  `listTerms(key, { includeRetired?, group? })` gives a picker's options in order; `group` narrows
  to the terms under one declared heading by its slug (made from the declared label, and kept when
  the theatre renames the heading), which is how `core.department`'s kinds, `production` and
  `organisation`, are read (R3-07); `getTerm(id)` gives a
  label for any term, retired or merged ones too; `assertTerm(id, key)` is the predicate to put on
  your own insert or update, then `.expect(1)`, so a retired term or one from another vocabulary
  is refused. Staff edit a module's terms on the Lists tab of its page in Admin
  (`/admin/modules/<module>/lists`, generated for any module that ships a vocabulary) and the
  theatre's own lists at `/admin/vocabularies`; a term in use can be retired but
  never deleted, and the restrict reference makes the database refuse it too. Merging terms
  (C-22) comes later; `core.term.merged` is declared for it.

## The unit of work

A change, its audit entry, its events and the jobs it queues commit together as one D1 batch, or
not at all. `unit.add(statement).expect(n)` guards a contended row: if the statement does not change
exactly `n` rows the whole batch rolls back and the caller gets a 409 refusal (the guard is an
insert into `core_guard` that a trigger aborts). A service receives the unit without `commit`.
`unit.afterCommit(fn)` runs after a successful commit; its failure never undoes the commit.

Every unit that writes a tracked table also writes a **unit record** to `core_audit_units`, added
by the kit at commit (U10): who acted, the route as declared or the job, listener or task by name,
the ability and what allowed it, each table written and how, and for a job the unit that queued it.
Modules do nothing for it, and cannot leave it out. `unit.audit()` still says what the change
meant. An entry names whose data it is about with `subject` (an account; a `core.account` record is
its own subject), and an update passes `change: { table, before, after }` so the kit keeps which
fields moved, with values only for short internal ones and never a personal value (the audit
module's spec, `docs/specs/audit`, has the rules). A write sent straight to the database (`env.DB.prepare('UPDATE ...')`) leaves no record, so
the conformance check refuses one unless the line ends `// outside-unit: why`, which is for the
kit's bookkeeping only.

A unit holds at most `core.units.statement-limit` statements (50). A fan-out (one row for each of
many people, performances or seats) is written set-wise, never one statement per row:

```ts
const ids = unit.insertSet(deliveries, recipients.map(r => ({ notificationId: r.id, channel: 'email', state: 'queued' })))
unit.expect(recipients.length)
unit.announce('lost-property.item.recorded', items.map(itemId => ({ payload: { itemId }, record: ['lost-property.item', itemId] })))
unit.audit(items.map(itemId => ({ action: 'create', record: ['lost-property.item', itemId] })))
```

`insertSet(table, rows)` writes every row with one `INSERT ... SELECT` over `json_each`, carrying
the rows in a single JSON parameter, and returns the ids it made in order. Ids and other
`$defaultFn` defaults (such as `col.createdAt()`) are made before the unit is built, because the
unit does not read. Every row gives the same columns; a column no row gives takes its SQL default.
Binary values cannot travel in a set. `announce` and `audit` take one item or a set; a set is one
statement, plus one statement per listener for the listener jobs, and each event in it is
delivered as its own event. Every audit entry of a unit, from however many calls, goes in one
statement, so auditing never pushes a unit past its limit. An entry's `action` is a kind of change
(`create`, `update`, `delete`, `state`, `grant`, `sign-in`, `export`, `erase`, `read`, `refuse`) or
the ability used; any other word is refused when it is added. A set holds at most `core.units.set-rows-limit` rows (500 by default;
the setting refuses more than 2,000) and its JSON parameter at most 1 MB, a fixed kit constant,
because row width varies by table and D1 refuses a string over 2 MB. Either limit refuses the unit
with `core.unit.too-large` before anything is written; larger work is a job in chunks. Job messages go to the queues a
hundred at a time.

**Reading once per request.** Every D1 call is a trip from the Worker to the database, and a trip
costs far more than the query. A service read that one request asks for several times (a checkout
asks for its performance three times) goes through `readOnce(key, read)`: the first caller reads,
later callers with the same key share that answer, each as its own copy. A unit's commit forgets
every such answer, so nothing read before a change is served after it. `getPerformance`,
`getProduction` and Payments' card companies use it. Reads that do not depend on each other go
together in a `Promise.all` rather than one after another.

## Events, jobs and tasks

`unit.announce(name, payload)` writes the event and, in the same batch, a job for each listener in
a module that is switched on. Payloads hold ids, numbers, enums and `code()` values only, never a
person's words. Jobs run from two queues (`prompt` and `bulk`); the job row is the truth, so a
duplicate message runs once and a lost one is sent again by the sweep. A failed job is retried
with back-off (`core.jobs.backoff`) and is dead after its attempts, announcing `core.job.died`.
The generated registry loads a listener's, job's or task's file when it first runs, not when the
Worker starts, so background code adds nothing to the Worker's startup time.
A job that cannot go on yet calls `job.defer(code)`: what it did commits, the attempt is given
back, and it runs again after a pause that doubles with each deferral (`job.deferrals`); a
deferral never makes a job dead.
Core alone may declare `events.listens: { deliverable: '<listener>' }`, the listener on
`'deliverable'`: it hears every event not marked `internal: true`, for the webhook sender. Stored states are queued, running, done, dead and cancelled; `cancelJob` (route
`POST /api/core/jobs/<id>/cancel`, ability `core.job.manage`) cancels a job that has not started. A
switched-off module's jobs wait. Tasks are declared with `every`, `dailyAt` or `weeklyOn` in the
theatre's time zone (UTC until setup sets it); the cron trigger runs only the latest due slot, once.
Each minute the scheduler asks, in one read for every task, which slots are already queued or still
running, and writes only the new ones, so the tick costs a handful of trips to D1 however many tasks
there are. The Worker uses Smart Placement (`nuxt.config.ts`) so it runs near D1 rather than near
the visitor.
A task that sweeps many items gives each its own unit with `inOwnUnits(items, work, { event, what })`:
it answers how many committed, passes over a refusal (another run got there first) and logs anything
else under `event`, so one bad item never holds up the rest.

## Modules, records, facts and pages

A **support module** (`support: true`, C-65) is a shared part with no switch of its own, such as
`occupancy`: it is on exactly while a module that is on requires it, directly or through another
support module, and off otherwise (`resolveOn` in `#kit/modules-store`). Switching it is refused
(`core.module.support`), a row stored for it is ignored, and it cannot also be `switchable: false`
or `onAtSetup`. Its requirers list it under `requires` as usual, so they import its services
without exception; switching a requirer on does not ask about it, and when the switch brings it on
or off, `core.module.enabled` or `.disabled` is announced for it too. Its migrations run like any
module's. Admin > Modules lists it under "Comes on with other modules", with its state and the
modules that need it, and no switch.

Switching a module off asks first. The confirmation also says how many people would lose the
members' area: holders of a `standing: true` fact of the modules going off whom no role and no
other module's standing keeps (`GET /api/core/modules/:id/impact`). A module adds nothing for this;
it declares its standing fact's `holders`. When the going modules' holders cannot all be listed
the count says "at least"; when another module's cannot, no count is shown, since it would be too high.

`uses` may name a module that is not written yet if the design has reserved its id
(`RESERVED_MODULE_IDS` in the registry); listening to it or contributing to its points then does
nothing. A record type may have no table and a fixed list of ids (`record({ ids: ['site'] })`). A
record type's owner, for an ability's `owner: 'refuses'`, is a column of its table (`owner`), or
`ownerVia`, the column holding its `parent`'s id, so the parent's owner counts: a membership fee
is its membership's holder's. The owner is compared through the account scope, so a record
written under an account since merged away is still the survivor's own, for `grants` and `refuses`
alike. A
fact resolver may give the accounts that hold it, `defineFact(resolve, { holders })`, read with
`factHolders(name, record?)`; without it the fact cannot be enumerated. It may also give `records(actor)`,
the ids of its record type it holds on for that person now. A check made with no record and allowed by
such a fact reaches every record, so a search it opens asks `factReach(actor)`: null when a grant or
the owner allowed it, otherwise the fact's type and the ids to keep to (none when the fact gives no
`records`). Box office's searches keep to the performances a steward is on shift for this way (0009). A fact on a record type may
say `pin: true`: the theatre can then map it to abilities for one named record of that type (Admin >
Roles > Automatic access, "For one post only"), and the fact is judged against that record whatever
record the ability is used on. The type's `core.record-resolver` offers the records to pick from
with `choices(limit)`. A pinned mapping whose record has gone grants nothing and shows as broken.
`lineage(record)` gives a record and its ancestors, nearest first, through each type's resolver `parent`;
access checks walk the same chain.

Within one request, `can` asks each fact once (for one person and record) and enumerates each fact's
holders once, so a menu that checks dozens of abilities sharing a few facts costs a few queries, not
one per entry; the menus also ask their entries together rather than one after another. A fact read
after a write in the same request is read again only through `fact()` or `factHolders()`.
A fact's `defaults` name its own module's or core's abilities. A module may also offer its own
abilities to another module's fact with `factOffers: { '<fact>': ['<own ability>'] }` (R3-28), such
as Rehearsals giving `productions.team-lead` its `rehearsals.schedule.manage`. The fact must belong
to core or a module listed under `requires` or `uses` (an offer to an absent `uses` module is ignored),
and the abilities must be the module's own and of risk
normal; the registry refuses anything else. An offer is additive and made once, when both modules
are first on, whichever comes last; it is recorded in `core_module_defaults` (kind `offer`, key
`<module>:<fact>`) and audited, so a mapping the theatre removes is never made again. A `core.navigation` entry
names a `menu` (account, members, console or live) and may set `hideEmpty` beside `count`; only an
account entry may use the ability `'signed-in'`. A theatre's page may not sit under a reserved
address prefix (`RESERVED_PREFIXES` in `scripts/checks/routes.ts`) or start with an underscore.

A `core.role-preset` contribution offers a role by key, made once when its module is first on. When
another module's preset has already made a role with that key (Spaces and Productions both offer
`technical-manager`), the role gains this module's abilities too, also once; a role the theatre made
itself with that key is left alone. See `layers/core/tests/integration/identity/role-presets.test.ts`.

An ability's `implies` names the module's own abilities by short name (`order.view`) and another
module's by full id (`core.account.find`). Another module's ability may come with one only when it
declares `impliable: true`, is of risk normal, and is owned by core or by a module the implying
module lists under `requires`; one it only `uses` is not enough. The registry refuses anything else
when it reads the manifests. An impliable ability may be neither privileged nor on a record type,
because it comes with its implier at every reach: whoever holds the implying ability through a
site-wide, module or record grant, or through a fact, holds the impliable one too, with no record,
and the audit names the implying grant or fact.

## Requirements

A module that can judge a condition contributes a source to `core.requirement` under its own id,
in `server/contributions/core.requirement/<id>.ts`:
`export default defineRequirementSource({ options, describe, check, holder?, holderAbility?, checkAbility? })`.
A host stores references as text, `<source>:<id>`, or `fact:<name>` for a fact, which core
answers. It asks with
`requirements.check({ accounts, refs, at?, record?, presented?, whenUnavailable })`, and every pair
of account and reference gets `{ verdict: 'met' | 'not-met', unavailable, until?, reason?, summary?,
evidence?, help?, quantity? }`. `whenUnavailable` is required: `'met'` where the requirement
restricts who may do something, `'not-met'` where it grants a benefit. A source that is off, absent
or fails answers unavailable. `quantity` (a whole number, nought or more) is kept only on a met
verdict. With `checkAbility`, a check about any account but the actor's own reaches the source only
if the actor holds that ability, and the read is audited against the account (one audit unit for
all the accounts one check reads); a job or task never holds it. A check carrying a typed value
counts against the `presented-value` rate-limit class, by session and by address; past it, the typed
value's pair (account `null`) answers not met and the value never reaches the source, while the
accounts named in the same check are still asked about.
`requirements.holder(ref, evidence)` gives staff with the source's `holderAbility` a display name,
and audits the read. A met answer may also carry `holderAccountId`, the account a source knows a
presented value belongs to (R-34). It is for the host's server code only: the property is not
enumerable, so an answer turned into JSON (a route returning it, a summary, an event or job
payload) leaves it out, and it is dropped from any verdict that is not met.

## Figures

A module answers figures about its own records through `core.measure`, one file per figure in
`server/contributions/core.measure/<name>.ts`, listed in the manifest as
`{ id: '<module>.<name>', file: '<name>' }`:
`export default defineMeasure({ label, unit, combine, by, filters?, ability, read })`. `unit` is
count, money, minutes or percent; `combine` is sum, distinct or level; `by` lists the breakdowns it
answers, the shared ones (`performance`, `production`, `season`, `collection`, `venue`, `space`,
`day`, `week`, `month`, `committee-year`) or the module's own `<module>.<noun>`; `filters` the keys
it narrows by. `label` is a catalogue key, and the module's catalogue needs `<label>.help`, a
sentence saying what the figure counts for the Figures catalogue; `bun run check` fails without it.
`read(query)` answers `{ rows: [{ keys, value, currency? }] }` or `'unsupported'`.
A ratio has no read: `ratio: { of, over }` names two figures and core divides them group by group,
leaving out a group with nothing under it. The registry refuses a figure not named under its module,
an ability nobody declares, another module's own key, and a ratio of a figure that does not exist or
does not break down as the ratio does.

Read a figure only through `readMeasure(id, { from, to, scope?, by, filter? }, actor?)` from
`#modules/core`. It refuses an unknown figure, an undeclared breakdown or filter, more than two
breakdowns, a filter of no values or more than twenty, and a reader without the figure's ability
site-wide or on the scope record, all before the module is asked. It answers `{ state: 'ok', rows }`,
`{ state: 'unsupported' }` or `{ state: 'unavailable', reason }`: the module is off, the read threw,
it outlasted `core.measures.read-budget`, or its answer held anything but asked keys and numbers (an
account id, a stray field, money without a currency, a count with one). A bad answer is logged with
the rule it broke, never the row. Unavailable is shown as unavailable, never as nought.
`listMeasures(actor?)` lists the figures a reader may read somewhere, each with its ability, so
something kept from a read (a report's copy) can be checked against the reader again later.

## Email outcomes

Cloudflare Email Sending reports each message's outcome (delivered, bounced, complained and so on)
to a second queue, `EMAIL_EVENTS` (`<worker>-email-events`), through the sending domain's event
subscription, a setup step in the dashboard. The Worker's queue handler sends that queue's batches
to `handleEmailEvents`, which hands each message to core's consumer, `core.email-events`
(`layers/core/server/email-events.ts`), with a unit of work of its own. The consumer answers
`'done'` (the unit commits and the message is acknowledged) or `'not-yet'` when the send is not
recorded yet, since an outcome can arrive 0.6 seconds after `send()`. The message is then tried again
after 5 seconds; a throw waits 30. After five tries the message is set aside in
`<worker>-email-events-dead`. The body names the recipient and the subject, so only the queue
message's id and the event's type are ever logged.

### The content store

Nuxt Content keeps each collection (the theatre's pages, the menu, redirects, policies) in D1 and
loads a collection, after a deploy changes it, in whichever request first reads it. Its row in
`_content_info` says "not ready" while the load runs, and every other reader waits up to 90 seconds
for it. A load cut short (the visitor left, the request was cancelled) used to leave that row "not
ready" for good: every read of the collection then waited 90 seconds and gave up, so the Admin
overview, whose site-readiness count reads the pages, never finished loading. The minute's cron
tick now mends the store (`layers/core/server/content-store.ts`): a row still "not ready" two
minutes after the tick first saw it is deleted, so the collection is loaded again from scratch, and
the tick then asks for one row of every collection, so the load after a deploy runs in the tick
rather than in a visitor's request. Separately, a count (`core.count`) that has not answered in three
seconds reads as zero, so no count can hold up a home page or a menu.

## Public components

A module offers a component to the fork's Markdown pages through `core.public-component`:
`{ id, component: 'CoreAccessApplication', alias: 'access-application' }`. The component's own name
starts with its module's name; the alias is what a content file writes (`::access-application`),
kebab-case, unique across modules and never an HTML element's name. The build refuses a clash, and
the core layer registers the component a second time, globally, under its alias.

## Policies

A policy (the privacy notice, the terms of use, the house rules) is a page at `/policies/<id>` put
together from Markdown sections. A module declares a policy with `core.policy` (id, title, summary,
order, and kind: `notice`, `terms`, `rules` or `statement`). Core declares `privacy`, `terms`,
`accessibility` and `visiting`. Every policy is linked from the footer and listed at `/policies`.

**Sections.** Any module adds a section to any policy by keeping a file at
`layers/<module>/content/policies/<policy>/<section>.md`; it shows while the module is on. A section
is one heading and its text. Its front matter is deliberately small, one `key: value` a line:

```md
---
title: At the bar
order: 110
revised: 2026-11-18
law: gb
when: 'setting="bar.age-check.description" is="true"'
---
```

`order` places the section among every module's. `revised` is the date the wording last changed in a
way a reader would care about; the page shows the latest. `law` is `any` (the default) or the
two-letter country whose law the section states: it shows only while `core.organisation.country` is
that country. `when` holds one or more conditions split by semicolons. `must-write: true` marks a
section upstream cannot honestly write for a theatre (how the site was tested): it is left off the
page until the theatre writes its own.

**Values that cannot drift.** A section never states a figure the console can change:

- `:setting{name="core.sessions.lifetime"}` quotes a public, quotable setting. A setting with no
  value until the theatre sets one must sit inside `::when{has="..."}` or carry a `fallback="..."`.
- `:fact{name="payments.card-providers"}` quotes a value worked out from the system's state, which a
  module contributes to `core.policy-fact` (a file whose `value()` answers `{ value, text }`).
- `::when{...}` … `#otherwise` … `::` shows text only while a condition holds. A condition tests one
  of: `setting="…"` with `is`, `not` or `above`; `has="…"` (the setting has a value); `module="…"`
  (the module is on); `fact="…"` with `is`, `not` or `above`.
- `::policy-table{kind="…"}` draws a table built from what modules declare: `privacy-records`
  (`core.privacy-record`), `cookies` and `browser-storage` (`core.browser-storage`), `suppliers` and
  `supplier-cookies` (`core.supplier`). A time in those declarations may be the key of a quotable
  setting, whose live value is shown.

A section quotes only core's settings and its own module's, since another module may be off.
`bun run check` fails a section that quotes or tests something unknown, not public, or possibly empty.

**The theatre's own words.** A theatre never edits upstream's files. A file at
`site/content/policies/<policy>/<section>.md` with the same name as an upstream section replaces it
(keeping its place, conditions and law unless it states its own); a new name adds a section;
`hidden: true` with a one-line `reason` drops one. `based-on: <hash>` records the upstream text a
replacement was written against, so a later change upstream can be pointed out. A folder holding
`_policy.md` (title, order, kind) declares a policy of the theatre's own.

**How it is put together.** The build collects every section into `.generated/policies.ts`
(`#policies`). `layers/core/server/policies/service.ts` decides which sections apply today;
`layers/core/shared/policies.ts` holds the pure rules, shared by the checks, the server and the
page, and `renderPolicy` writes a policy as plain Markdown with every value filled in. The page
draws each section from the `policies` content collection, so tokens show live values.

**Versions.** `core_policy_versions` keeps a policy's whole text as it read at one time. A version is
written the first time the text is found to differ from every version kept (`currentVersion` in
`layers/core/server/policies/versions.ts`, and hourly by `core.record-policy-versions`), so a change
of wording, of a quoted setting or of which modules are on each makes one. Versions are listed at
`/policies/<id>/versions`. What a person agreed to points at a version: a module calls
`currentPolicyVersion('<policy>')` from `#modules/core` and stores the id, as the box office does on
an order (`terms_version_id`) at checkout and when reserving, and core does on an account when a
person first makes it theirs.

**Readiness.** Site readiness lists what the policies still lack
(`layers/core/server/policies/readiness.ts`): sections only the theatre can write, replacements the
default wording has moved on from, facts the text would state if they were set, and default text
not yet named in `core.policies.reviewed`.

Not built yet: telling people when a policy they agreed to changes, and packs of law for countries
other than the UK.

## External calls

`externalCall(name, { reference, call })` records the attempt, makes the call with an idempotency
key, then records the outcome and applies it through the module's `outcome` handler. A call that
throws or times out leaves the attempt with no outcome; the `reconcile` handler asks the provider
later. Nothing is shown as done before its outcome commits. Each "unknown" from `reconcile` is
recorded, and the attempts asked least recently go first, so a few that never settle hold up no
others. Declare `call({ giveUpAfter: '1d' })` to have an attempt still unknown after that long settled
as failed, with `data.reason` `'gave-up'`; without it, reconciling never gives up.

## Realtime

News pushed to open pages over a WebSocket, so two devices stay in step without asking
(`#kit/realtime`, modelled on Mailflare's RealtimeHub). It is a hint to read again, never the
record: every page that listens must still be right, only slower, without it.

- **Rooms.** A room is one `RealtimeHub` Durable Object (binding `REALTIME`, exported from
  `layers/core/server/entry.ts`). Every account has its own, `accountRoom(accountId)`, which each
  of its devices joins. Sockets hibernate, so a quiet room costs nothing.
- **Tickets.** A page posts to `/api/core/realtime/ticket` for a ticket: a claim to one room,
  signed with `CORE_SESSION_KEY` and good for a minute. It opens `/api/realtime?ticket=...`; the
  Worker's entry checks the ticket and hands the socket to the room. Nitro is not involved, since
  it cannot pass a socket back.
- **Publishing.** `publish(room, channel, data?)` after the commit (`unit.afterCommit`). It never
  throws. Payments' `sessionChanged(unit, sessionId)` is the pattern: it tells the seller's room
  that `payments.session` changed, and the till reads its session again.
- **Listening.** `useRealtime(channel, on)` in a component: one socket for the page, shared by
  every listener, with a heartbeat and reconnection. `on` is called with the news, or with `null`
  when the socket comes back after a gap. `connected` says whether news is arriving, so a page
  that polls can stop while it is and carry on by itself when it is not.
- **Devices.** A device is a browser, with an id and a name kept in its own storage. The room
  says who is in it (`devices`), and devices talk to each other on channels named `device.*`:
  `send(data, { keep })` passes a message to the others, and with `keep` the room holds it for a
  device that arrives later (`ask()`, or starting to listen, brings it marked `kept`). The room
  forgets what it kept when the last device leaves. A device cannot publish on any other channel.
  The till's linked sale (`device.payments.till`, in `usePaymentsTillLink`) is the pattern: each
  message is the whole sale with a revision number, the newest wins, and money is never passed
  this way. A till panel must take up a `modelValue` it did not emit (Bar's `adopt`, Box office's
  `restore`); `useTillPanel` below tells it when.
- **Till panels.** A panel (`app/till-panels/<Name>.vue`, named by a `payments.desk-basket`
  contribution) takes `modelValue`, `locked`, `summary`, `settled` and, if it declares it,
  `pricing`, and emits `update:modelValue`. `useTillPanel<Sale>(props, emit, { given, emptied })`
  (Payments) is the panel's side of that: `say(sale)` states the panel's sale, or `null` for
  nothing; `given(sale)` is called with a sale the panel did not say (a linked device, or a
  payment picked up after a reload); `emptied({ paid, byTill })` is called when the panel holds
  nothing, with `paid` true after a payment and `byTill` false when it is only the panel's own
  `null` coming back. A panel does not compare values or watch `locked` to work these out.
- **Another account's room.** A module that has decided an account may join another's room signs
  it a grant (`signGrant({ room, accountId, expires })`); the page keeps it and passes it to
  `useRealtime(channel, on, { grant })`, and the ticket route trades it for tickets to that room
  while it lasts, for that account only. A grant carries no authority beyond hearing and speaking
  in the room. `holdUnder(code, value, until)` and `heldUnder(code)` hold a value under a short
  code for someone to type, with no table behind it. The till's link code
  (`layers/payments/server/till-link.ts`) uses both: a six digit code, good for two minutes, buys
  a pass to the seller's room for twelve hours.
- **Without the binding** (`nuxt dev`) the ticket route answers `available: false` and pages keep
  to their own reads.

## Signing

A module that issues codes a device must check with no connection (door codes, membership cards)
declares a purpose and signs under it; the kit owns the keys (F-37):

```ts
signing: [{ purpose: 'box-office.door-code', rotateEvery: '90d', keepFor: '1460d' }],
```

```ts
import { signing } from '#kit/signing'
// What is signed may name the key: pass a function of the key id, and the key named is the one that signs.
const { keyId, signature } = await signing.sign('box-office.door-code', keyId => `tkt.${keyId}.${code}`)
const genuine = await signing.verify('box-office.door-code', keyId, `tkt.${keyId}.${code}`, signature)
const keys = await signing.publicKeys('box-office.door-code') // for the device's offline data
```

- Keys are ECDSA on P-256 with SHA-256 (`ES256`). A signature is 64 bytes (r and s), base64url; a
  public key is the 65-byte uncompressed point, base64url, which a browser imports with
  `crypto.subtle.importKey('raw', bytes, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])`.
- The first signature under a purpose makes its key. The daily task `core.rotate-signing-keys`
  makes a new current key every `rotateEvery`; the old key then only checks, for `keepFor` counted
  from when it stopped signing, so anything signed can be checked for at least `keepFor`. After
  that it is retired and checks nothing.
- The private part is sealed with `CORE_ENCRYPTION_KEY` in `core_signing_keys` and never leaves it.
  It is erased as soon as the key stops signing. Public parts are kept for ever.
- An Owner can retire a key at once (`POST /api/core/signing-keys/:id/retire`, ability
  `core.signing-key.retire`). Without `{ confirm: true }` it refuses with
  `core.signing-key.confirm-needed`, whose reason says what retiring would invalidate. Retiring the
  current key makes a new one straight away. `GET /api/core/signing-keys` (`core.health.view`)
  lists the keys in use with their dates and the same sentence, for the Health screen.
- A route signs only under its own module's purposes. A module that adds a kind of code to another
  module's point signs through that point, so the host makes the call.
- A signature proves the theatre issued a code. It does not prove what the code stands for is still
  valid, and a signed code is not a secret.

## Secrets and keys

A module declares what it reads under `secrets` (Worker secrets, set in the Cloudflare dashboard) or
`credentials` (keys typed into the app). Only `CORE_ENCRYPTION_KEY`, `CORE_SESSION_KEY`, `CORE_SETUP_CODE`
(read by first-run setup until an Owner exists) and the break-glass `CORE_OWNER_RECOVERY` are secrets; every other key is a credential (Matt, 17 November),
and nothing the site can hold is set on the Worker (Matt, 19 November). A new module declares no
secret unless the app cannot run, or cannot be recovered, without it.

The Deploy to Cloudflare button asks for every secret that is not `optional`, so each one is listed
in `.dev.vars.example` (with no value) and described under `cloudflare.bindings` in `package.json`.
The conformance check refuses a needed secret missing from either, and a name no module declares.

```ts
credentials: {
  MEMBERSHIP_LIST_KEY: credentialDecl({ needed: 'when-used', manage: 'membership.verification-list.manage', confirm: true }),
},
```

- `credential(name, scope?)` reads it: the value saved for `scope` (a record, such as a payment
  provider account), then the one saved for the whole site. It never reads the Worker. A site set up
  before 19 November may still hold a credential as a Worker secret of the same name: the minute's
  cron tick saves each such value into the app once, where nothing is saved yet (audited by name),
  and copies a `NUXT_PUBLIC_TURNSTILE_SITE_KEY` variable into `core.sign-in.turnstile-site-key`.
  After that the Worker copies are unused and can be deleted. Values are sealed with `CORE_ENCRYPTION_KEY` in
  `core_credentials`; only the last four characters of a long one are kept in the clear, as a hint.
- `manage` names the ability that may save or remove it on the shared keys form. A page shows that
  form with **KeysCard** and the names it manages (`<KeysCard :names="['MEMBERSHIP_LIST_KEY']" />`);
  it loads through `GET /api/core/credentials?names=`, saves through `POST /api/core/credentials`
  (`{ keys: { NAME: value | null } }`, null removes), asks for a fresh sign-in and audits each by
  name, never value. Keys the viewer may not manage are left out. Labels are
  `<module>.credentials.<name>.label` and `.help`, the name lower-cased and kebab-cased without the
  module's prefix (`membership.credentials.list-key.label`).
- `confirm: true` is for a key whose replacement breaks what the old value made: the form asks
  first, with `<module>.credentials.<name>.replace-warning`.
- A credential saved per record on its own screen leaves `manage` out and saves through its own
  route with `setCredential` and `clearCredential`, as Payments does for each provider account's
  keys, drawing the fields with **CredentialFields**. The module's "Set up" card asks for one only
  while a record in use lacks it: the module contributes to `core.credential-use` a file whose
  `missing()` answers those names (Payments: the keys an active provider account lacks). With no
  contribution, a per-record `when-used` credential is never asked for there.

## Settings

```ts
defineSettings('box-office', {
  'holds.length': setting.duration({ default: '15m', min: '5m', max: '1h', change: 'box-office.settings.manage' }),
})
```

Read with `await useSetting('box-office.holds.length')` on the server (seconds for a duration);
components use `usePublicSettings()`, which sees only public settings. A value outside the limits
cannot be saved, and a stored value an update has since narrowed reads as the default (the health
check `core.settings` names it). A quotable public setting can be quoted in content as
`:setting{name="box-office.fees.booking"}`. `onChange: 'reason'` makes a change need a written
reason and `onChange: 'confirm'` a second confirmation; the `change` ability still decides who may.
The settings screens also ask before saving a quotable setting, stating the change and that public
pages will show the new value (journey 10); the server asks this only of `onChange: 'confirm'`.
A confirmed choice or duration may name `confirmNotes`, a GET route asked with `?value=` (the new value,
seconds for a duration) and answering `{ notes: { [value]: sentence } }`: the confirmation adds the
sentence for the value chosen, such as what the public will then see or how many records a shorter
retention period deletes.
Saving a setting asks for a fresh sign-in (`core.access.fresh-within`) only when it declares
`onChange`, whatever the ability's own `fresh` says (Matt, 16 November); `can(..., { fresh })`
is the override, and only the kit's settings code may pass it (the conformance run checks). It
changes freshness alone: a privileged ability still needs a strong sign-in. Reads never ask for a
fresh sign-in (Matt, 17 November): a route answering a GET or HEAD sets `reads` on the context and
`can` then skips freshness, so a screen loads, and flags such as `canChange` hold, however long ago
the person confirmed; the save or action asks. The one exception is a download that takes data off
the site (Matt, 10 December 2026): a route declared `fresh: true` asks for a fresh sign-in although it
only reads (the audit log's export and a list's subscriber export). It needs an ability, and the kit
passes `{ fresh: true }` to `can` for it. `PageList` fetches its export through `$api`
(`useDownload`), so the confirm dialogue opens over the list and the file then saves; a plain link
would save the refusal as the file. A setting that a table's
`retention`, or a column's `retain until`, names is a retention period and always confirms: the
registry makes it `onChange: 'confirm'` unless it asks for a reason. A section is reset by saving it with
`reset: true` on each of its settings.

`whenModule: 'membership-fees'` says a setting only applies while that other module is on: the settings
screens and their search leave it out while the module is off (the value is kept, and `useSetting`
still reads it). Use it for a setting a feature of the other module needs, not to hide a module's own.

Durations may also be written `6mo` or `7y`; a month is 30 days and a year 365. `formatDuration`
and the `DurationInput` component (a number and a unit, `v-model` in seconds, `min` and `max` as
seconds or written durations) show a value in the largest unit that divides it exactly, and the
control offers only units that can hold a value between the limits. A setting counted in days names
its units, `units: ['week', 'day']`, so its control offers no hours or seconds. A duration setting's label and
help never name a unit, since the control does; the conformance run checks.

Every change is in `core_setting_changes`. `GET /api/core/settings/history` lists them newest first,
filtered by `key`, `module`, `page` and `actor`, paged with `before`; the whole history needs
`core.audit.view` and each search is audited, while one setting's history is open to whoever may
change it. Each settings item carries `lastChange`. `POST /api/core/settings/history/<id>/revert`
sets the value back through the ordinary save, with the reason "Reverted"; back to the default is a
reset, and a sensitive setting has no Revert.

`core.lists.page-size` (25, 50 or 100, Advanced) is how many rows a list shows when its address
gives no size.

### Pages of settings

Where settings are shown is declared per group (the first part of a short key), never per setting;
`scope` is refused. Every setting has exactly one home, a generated page or a bespoke screen:

```ts
settingPages: { desk: { place: 'admin', group: 'modules', order: 20 } },   // makes the page and its entry
settingGroups: {
  'items': { page: 'desk' },                // a page of the module's own
  'retention': { advanced: true },          // the shared Advanced page, under Upkeep
  'sending': { screen: '/admin/email' },    // a bespoke screen manages it; no generated page draws it
},
```

A group not named is on the module's own page: the Settings tab of the module's page in Admin,
`/admin/modules/<module>`, which console staff open from the cog on the module's console pages.
`place` is always `admin`: no page of settings is made in the console. A named `admin` page is another
tab, at `/admin/modules/<module>/<page>`; `about` is reserved for the About tab. Core has no page of its own, so
each of its groups names a home; the table is `layers/core/module/settings.ts`. A single setting may
carry `screen` where only part of its group is bespoke. A setting or group names a screen only once that screen shows and saves it: no setting may be reachable only through the API. Page ids are `<module>.<page>`, plus
`core.advanced` and each module's `<module>.admin`. A page's name is
`<module>.settings-pages.<page>`. The conformance run fails for a screen that is not a page. In
code, `useRegistry().settingPages` and `.settingHomes` say where everything is.

A renamed setting carries `replaces: '<old full key>'`: the old key's stored value is carried over,
`useSetting` still answers to the old key, and the old row goes when the setting is next changed.

The core's locale settings are `core.site.name` and `core.locale.time-zone` (both unset until
setup), `core.locale.currency` (GBP), `core.locale.language` (en-GB) and `core.locale.day-start`
(04:00). Until the time zone is set, scheduled tasks run on UTC and `today()` and `localDate()`
refuse rather than give a date in the wrong zone.

A server that quotes money in a refusal, an email or a document uses `moneyInWords(minor, currency?)`
from `#kit` ("£12.50"), or `moneyFormatter(currency?)` for a loop of figures. Both read
`core.locale.language`, take the theatre's currency when none is given and use that currency's own
minor digits; never write `Intl.NumberFormat` over `/ 100` by hand. `dayInLanguage(date)` writes a local date the same way ("14 March 2027"). `SECOND` from `#kit` turns a
duration setting, held in seconds, into milliseconds.
`addDays(date, n)` and `addMonths(date, n)` from `#kit/clock` move a local `YYYY-MM-DD` date by
calendar days or months, either way, beside `previousDate`; never add `86_400_000` to an instant to
reach the next day.
The pure formatters underneath, which read no setting, are in `#kit/formats`: `dayInWords(date)`
("14 March 2027", in British English) and `minorFormatter(currency, language?)`. Kit code that
cannot import the settings store, such as `formatSetting` in `#kit/settings`, uses these.

## The interface

Screens use Nuxt UI v4 components first, on Tailwind CSS v4, as in Mailflare; reach for custom
markup only where Nuxt UI has nothing suitable. The core layer registers the module, its stylesheet
(`layers/core/app/assets/css/main.css`) and the shared component defaults (`app.config.ts`).
Icons are bundled at build time, so nothing is fetched from Iconify while the Worker runs.
Shells, page types and the navigation declaration are in [interface.md](interface.md).

## Practice mode

Practice mode (`docs/specs/practice-mode`) runs the real live screens on a throwaway copy of the
theatre. A module does not branch on it: the kit swaps the request's bindings, and the module
declares only what the kit needs.

- **The store.** `PracticeStore` (`#kit/practice/store`, binding `PRACTICE`) is a SQLite-backed
  Durable Object, one per person, named `practice:<account id>` and made from the same migration
  bundle as D1. `storeDatabase(stub)` (`#kit/practice/database`) wraps it as a D1Database, so the
  unit of work commits whole or not at all there too. Its four tables of its own
  (`core_practice_session`, `_outbox`, `_calls`, `_task_results`, in `#kit/practice/tables`) are
  made after the bundle and never exist in D1. Proof P-PM-1 is in
  `tests/integration/practice-store.test.ts`.
- **The mark.** A practice tab sends `Proscenium-Practice: 1`. `defineRoute` reads the actor from the
  real database, then hands a marked request to core's practice gate, which checks the person may
  practise the session's scenario and swaps the context to the store (`practiceEnv`): `DB` is the
  store, files go under `practice/<account id>/`, cache keys under `practice:<account id>:`, and
  there are no queues, no mail binding and no credentials (`credential()` answers null). Inside, the
  person holds exactly the scenario's abilities. An unmarked change whose referrer is a
  `/practice/` page is refused `core.practice.unmarked-request`.
- **A route's `practice` option.** `'refuse'` refuses a marked request (`core.practice.not-in-practice`):
  signing in and out, passkeys, the authenticator, recovery, data requests and setup say so.
  `'outside'` runs against the real database whether marked or not: the practice routes that start,
  list and leave sessions. `'ticks'` marks a read that may tick a task, such as opening one venue's
  emergency card: inside a store the scenario's checks run after it as they do after a change.
- **Nothing leaves.** `externalCall` in practice never calls out: the call handler's `practice`
  answer (`defineCall({ ..., practice })`) is recorded and settled as the provider's would be, or
  `'ask-trainee'` waits for the practice card reader; a handler with none is refused
  `core.practice.no-outside-calls`. Any other server `fetch` throws the same refusal. Jobs a practice
  unit commits run in the store after the response; realtime rooms and held codes take the
  session's prefix (`practiceName`). Core's mailer writes to the store's outbox instead of sending.
- **A table's `practice` option.** `'empty'` (the default), `'copy'` or `'replace'`. A copied table's
  rows come across when a store is made, each column through its erasure rule, special and sealed
  columns as null, account columns pointing at the store's "Practice staff". A `'replace'` table's
  rows come across the same way, for the module's sample set to swap for stand-ins (Payments keeps
  the theatre's cash account and adds the practice card reader). The build refuses
  `copy` on an audience or members table, an append-only table, or one with a required special column.
  `practiceRows`, a fixed SQL condition on the table's own columns, copies only the rows it matches:
  `core_files` copies its public, ready files that are neither deleted nor temporary. A per-row
  column (`col.perRow`) is copied as the class its row names, through that class's erasure rule.
- **Contributing.** A scenario is a `core.practice-scenario` entry (the live page it opens, the pages
  it allows, the abilities it acts with, its sample sets and tasks). A sample set is a
  `core.practice-sample` file, `definePracticeSample({ after, seed })`, whose `seed(unit, context)`
  writes fictional records through the module's own services and returns named results such as
  `{ tonight: 'perf_...' }`. A scenario's task checks are one `core.practice-check` file keyed by the
  scenario id, `definePracticeChecks({ taskId: async context => boolean })`, run after each marked
  change and each marked `'ticks'` read; `context.answer` is that request's path and response body,
  for a task that leaves no row (turning a ticket away, opening a card). A response that ticked a
  task carries `Proscenium-Practice-Ticked: 1`, and `$api` reads the panel again on seeing it. A task with `when: '<result>'` is set only where a sample set returned
  that result. Core's own sets are `core.people` and `core.tonight` (tonight's and tomorrow's
  performances).
- **In the app.** Live pages are served again under `/practice/live/...` inside the practice frame,
  and `$api` marks every request from a `/practice` page; `docs/kit/interface.md` ("Live mode")
  says how. A scenario's `runnable` tasks run in the store from the panel's "Run now"
  (`POST /api/core/practice/run`); nothing runs a store's tasks on a timer.
- **Ending.** `endPractice(accountId, reason)` (core's `server/practice/session.ts`) deletes a store,
  its files and its cache keys; erasure and merges call it. A store's alarm ends it when idle or at
  the end of the show night.

## Testing

Unit tests run in Node; integration tests run in workerd with a local D1, using the fixture
modules in `tests/fixtures/modules` (their migrations are in `tests/fixtures/migrations`,
written with `bun run db:generate -- --name <what> --owner fixtures`). Browser tests run the built
Worker under wrangler. Everything runs on Linux.

Integration files share one workerd runtime per test worker rather than starting one each, which
is most of what made the suite slow. Each file still starts as if alone: `setup.ts` reloads every
module after the file (so module-level state in a helper or fixture never carries over), and
`tests/integration/fresh.ts` empties D1, R2, KV and the rate-limit counters before it. The first
file in a runtime applies the migrations with the kit's runner; later files replay the schema it
left in one batch. A Durable Object other than the rate-limit counter keeps its storage between
files, so a test that uses one names its objects with fresh ids. On CI the unit and integration
tests run in four shards and the browser tests in four more, against one shared build; coverage
thresholds and the audit ratchet judge the merged report.

In an integration test that calls a route, send a `Host` header (the `call()` helper does): h3
builds the request URL from it, and without one origin checks see `localhost`.

**The audit ratchet.** After each integration file, `tests/integration/setup.ts` reads the file's unit
records (U10), and `tests/audit/reporter.ts` judges the whole run: every route, job, listener and task
the tests ran that changed something must have written an audit entry naming a record
(`unit.audit({ action, record })`) in each of those units. One that did not fails the run, naming
itself, unless `audit-baseline.json` lists it under `bare`; a listed one now audited fails too until
it is taken off, so the list only shrinks. `bun run test:integration` with `AUDIT_BASELINE=write`
rewrites the list, for removing what is fixed; adding to it is for review to refuse. `quiet` lists the
abilities still declared `audit: false` under which a changing route runs, which the conformance check
otherwise refuses. `bun run metrics` counts both lists as "Actions with no audit entry". Both lists are empty
since 29 November 2026, so every change the tests run is audited. The run's summary names any listed
source it never saw: one that now writes only bookkeeping tables leaves no unit record, so a full
run that does not see it means it can come off.

The ratchet judges only what the tests run, so CI also lists what they never reach. After the shards'
reports merge, `bun run audit:reach` reads the merged coverage (`coverage/coverage-final.json`) and
finds every changing route (POST, PUT, PATCH, DELETE), job, listener and task whose handler (the
function its file hands to `defineRoute`, `defineJob` and the rest) ran no statement. A route stopped
by its ability check before its handler counts as not reached. Each one must be listed under
`unreached` in `audit-baseline.json`; a new one fails CI naming itself (add an integration test that
runs it), and a listed one a test now reaches fails until it is taken off. `AUDIT_BASELINE=write bun
run audit:reach` rewrites the list after a coverage run. `bun run metrics` counts it as "Changing
sources no test reaches".

## Measurements still owed

- **Building a large set in the Worker.** Rule U9's limits were measured on 2026-11-16 on a
  throwaway D1 through the HTTP query API: a unit writing a 10-column domain set with its events,
  listener jobs and audit took 386 ms at 500 rows, 514 ms at 2,000 and 1.1 s at 8,000, with no
  statement over 77 ms. The Worker's own processor time and memory to build the JSON parameters
  were not measured, and the free plan gives a Worker little processor time, so the default stays
  at 500. Measure that at the first deployed site before raising it.

## Where the build departs from the specification's wording

These were settled while building and accepted by the Foundations workstream, which records them
in the specification's "As built" list; this guide is the reference from here on:

- `defineTable(name, columns, options)`, as ruled for scoped ids; the worked example's older order
  `(name, options, columns)` is not supported.
- The content token is `:setting{name="..."}` rather than `:setting{key}`, because `key` is
  reserved in Vue and never reaches the component.
- Points are read with `usePoint(name)`; `point()` is the manifest helper that declares one.
- Cross-setting rules are declared in the manifest field `settingRules`. A save of several settings
  (`changeSettings`, and `PUT /api/core/settings`) checks each module's rules once, against all its
  changes together, so dependent settings save in one go in any order. A rule that already failed
  before the save does not block it; one the save breaks is refused, naming in `fields` the change it
  blames (the first whose removal lets the rule hold) as well as `value`.
- The jobs of a switched-off module wait (M4) rather than run.
- External calls are declared in the manifest's `calls` section, each with a handler file.
- Sweeps (stuck jobs, lost messages, reconciliation) run inline in the minute's cron tick; pruning
  old history is the daily task `core.prune-history`.
- Rate limits (F-36): each class's allowance is the `rate` setting `core.rate-limits.<class>`, a
  count in a period. Email sign-in counts three ways apart: `sign-in-network` per network address
  on the public sign-in routes (high, as a students' union shares one address), `sign-in-link` per
  email address asking for a link and `sign-in-code` per email address trying a code; `sign-in`
  covers the other identity routes. A network address is Cloudflare's `CF-Connecting-IP`, never
  the caller's own `X-Forwarded-For`. A route's refusal says how long to wait (`waitRemedy`). The
  sign-in classes, `public-form` and `presented-value` count in the RateLimitCounter
  Durable Object (binding `RATE_LIMITS`), one object per class and caller, shared by every
  instance; the others count in memory in each instance. Cloudflare's rate limiting binding was
  evaluated and not used: its period is fixed at deploy to 10 or 60 seconds and its counts are
  approximate and kept per location. Call `countAgainstRate(class, who)`; it answers
  `{ allowed, retryAfter }`.
- Pending migrations are applied automatically only where `PROSCENIUM_AUTO_MIGRATE=1`. Dev,
  preview and tests set it, and until F-28's maintenance page and Apply button land a live site
  sets it too, as a Worker secret (the root README's "Setting up a new site"); it goes when they do.
- In phase 1 `notifyAddress` sends at once, inside the caller's job, so the job's lane is the lane;
  a notification type's `lane` takes effect with the full pipeline in phase 2.
- An upload is one request carrying the bytes, rather than a begun upload and a second request.
- `core_notifications` has the account as its subject; the spec's `{ account, email }` subject
  is not a form the kit allows, and the `address` column is used only once `notifyAddress` joins
  the pipeline. Phase 1's `notifyAddress` still sends at once and records nothing.
- The suppression list's keyed hash uses `CORE_SESSION_KEY`, so rotating that secret empties
  the list in effect, and orphans every module's address digests (`addressDigest`, such as the
  bar's receipt addresses on tabs), which then match no verified address.
- **Round-ups (C-33).** My notifications offers "As it happens", "Once a day" or "Once a week"
  for a topic with at least one type declaring `digest: true`, kept on the email channel's
  preference row; other types in the topic still come at once, and the inbox copy always arrives at
  once. The hourly task `core.send-digests` sends what was held before the latest
  `core.notifications.digest-time` (daily) or that time on `core.notifications.digest-day` (weekly),
  in the theatre's time zone, as one `core.digest.members` or `core.digest.audience` email per
  person and side listing each held message's subject once; each held delivery becomes sent with
  `rolled_into_id` naming it. A topic switched off since drops what it held; one set back to "As it
  happens" sends it on the next run. Both settings are on the Email screen under "Round-ups". Types
  that join: `core.credit.added`, `training.record-awarded`, `training.record-expiring`,
  `training.evidence-submitted`, `front-of-house.rota-published`,
  `front-of-house.night-report-ready`, `reports.scheduled-sent`, `bar.stock-item-low` and
  `festival.plan-changed` (`layers/core/tests/unit/digests.test.ts` holds the list).
- **Message wording (C-31).** One wording covers both channels, as the shipped wording does, so the
  drafts and versions have no `channel` column. The editor also sets the button's words (`action`).
  "Send me a test" uses its own type, `core.template.test`, whose words a content resolver reads
  from the draft, so the test carries no button to the type's link.
- On a merge, a notification preference moves to the survivor unless the survivor has one for the
  same topic and channel, which stands; it is not restored by undoing the merge.
- Vocabulary terms keep `slug`, `label`, `description` and `icon` as public columns rather than per-row
  columns classed by the vocabulary's `term_class`: a per-row column needs a subject, which
  `core_terms` does not have. No vocabulary core ships is internal; one that is waits on the kit
  supporting a class taken one hop away.
- A vocabulary is made when its module is switched on (the `core.module.enabled` listener) and,
  for modules that are always on, the first time any vocabulary is read.
- A file with `record` access is not served until a module answers `core.file-access`.
- The theatre's own files (its logos) have the owner `site`, so there is no `core.branding` record.
- A set given to `announce` is a list of `{ payload, record? }`, since each event may name its own
  record. `insertSet` has no conflict clause: a caller that must skip rows already written (a
  notification's dedupe key) reads them before building the unit and guards the set with
  `expect(n)` (U2, U4), so a duplicate written meanwhile rolls the unit back and the job retries.
- The erasure scan runs after every integration test file (`tests/integration/erasure-scan.ts`):
  for each person the file erased, no column of any registry table may still hold their name (six
  letters or more) or one of their addresses, unless the column is declared `retain` or
  `col.public` (a printed credit stays), or a live account still uses the same name or address. A
  finding fails the file and names `table.column`. An erasure the registry cannot express, such as a
  row that holds an address but no account, is a `core.erasure-handler` contribution; core's own
  delete sign-in links by address. Another person's inbox message or notification that names the
  person erased (such as an approver's "claim to approve") keeps its words with each whole-word
  mention of the name or an address replaced by "a former member" (`core.mentions`; see "Mentions of
  a person erased" in the decisions).
- The soft-dependency run (foundations M3), `bun run test:soft-dependencies [module]`, nightly in
  CI: for each module and each module in its `uses`, the module's integration files that name that
  module run again with it kept off (`TEST_MODULES_OFF`; a trigger in the test database turns it
  straight back off, however a test switches it on). A test of what the link adds, which sets up
  through the other module, skips itself with `it.skipIf(keptOff('<module>'))` from
  `tests/integration/helpers`; anything else that fails means the module breaks without its soft
  dependency, and the module is fixed.

### Content warnings, staging effects and age

Built as the content warnings slice (core spec part 2, "Later slice"). Where it departs from, or is
narrower than, the specification:

- **Existing sites.** The migration moves the four effect terms out of `core.advisory` into a new
  `core.staging-effect` vocabulary (ids unchanged), moves their rows to `core_production_effects`,
  grades every other warning `depicted` with `level_assumed`, and converts numeric `age_guidance`.
  Text it cannot convert is appended to the content note. The first `ensureVocabularies()` after that
  adds the headings, the starting terms a site lacks, and an "Other" heading for terms the theatre
  made itself (`adoptHeadings`).
- **Reads.** `guidanceFor` and `beforeYouCome` are in `layers/core/server/programme/guidance.ts`.
  `notAtThisPerformance` is always empty until performance exceptions (story C-55) are built.
  A merged term is folded in the read, by `merged_into_id`, because term merging has no screen yet.
- **Event.** `core.production.updated` carries `guidanceAdded: { effectTermIds, warnings }`; the
  payload rules require ids to be named `...Id`, so the effects list is `effectTermIds`.
- **Public page.** `ageGuidance` stays as a worded string for older callers; `ageMin`, `ageRestricted`,
  `effects` and graded `advisories` are new. A warning still `level_assumed` shows no level word.
- **Tooling.** `bun run db:generate -- --hints '<json>'` passes Drizzle Kit's rename-or-create answers
  through, which it needs when a column appears and there is no terminal to ask in.
