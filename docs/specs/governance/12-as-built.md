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
- **Requirement sources wait for GV-17.** The `governance.member-of:<body>` and `governance.post-holder:<post>` requirement sources are not built yet. Until then a post can require `fact:governance.member-of`, which core answers for any body.

**Not yet built.**

- everything from the document register onwards

## The console's Committee, Body and Post screens (part 5)

The Committee screen (`/console/governance`, menu Governance > Committee, ability
`governance.term.view`) lists every live body the reader may see, in order, each with its posts in
constitution order. A post's row says who holds it and until when, and shows **Vacant** or how many
seats are free; **Name hidden** marks a holder who has not agreed to be named publicly. Whoever
records terms sees **Record a term** on a row with a free seat; right-clicking a row, or its menu,
offers recording, ending each holder's term and editing the post.

- **New body** (ability `governance.body.manage`) opens a dialog: name, description and whether it
  shows on the public page. **New post** opens a side panel: name, key (filled from the name until
  edited), what the post does, the post's own address, seats, how long a term lasts (number of days
  only when the rule asks for it), whether it is filled by election, and whether it is listed.
- The Body screen (`/console/governance/bodies/:id`) shows one body, archived or not, with its
  posts, posts count, free seats and whether it is public. Edit body and Archive or Restore are in
  its menu; archiving offers Undo.
- The Post screen (`/console/governance/posts/:id`) shows every term of the post, newest first,
  with its state (Starts later, In office, Ended), capacity, dates and end reason. **Record a term**
  is the main action; a term not yet ended can be ended from its row.
- Record a term picks the person from `GET /api/governance/posts/:id/people` (ability
  `governance.term.manage` on the post, at least three letters), so recording terms does not need
  the site-wide people search. The end date is left empty to follow the post's rule.
- End a term asks why and the last day in office. **Recorded in error** asks no date: the term is
  removed from history (its last day becomes the day before it started).

Routes added: `GET /api/governance/committee` (`{ bodies, mayManageBodies }`), `GET
/api/governance/bodies/:id` (one body's view and `mayManageBody`) and the people picker above. A
member of one body, holding `governance.term.view` through **Member of a body**, sees only that body
on the Committee screen and is refused another's Body screen.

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
