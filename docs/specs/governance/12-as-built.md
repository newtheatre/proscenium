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

- the console screens (next slice)
- the public committee page and the term-started message that asks for consent (GV-05, GV-06)
- "Your posts" (GV-22)
- everything from the document register onwards
