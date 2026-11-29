# 12. Build notes

What the build did where the specification left a choice, and what is still to come. Kept in step
with the code; a story listed here as not built is not built.

## The gate (PD-01 to PD-04)

Built: positions (`productions_positions`, seeded with part 2's fifteen when the module is switched
on, keyed by `seed_key` so switching it on again adds nothing), the team (`productions_team_members`),
the three facts, `listTeam` and `teamPositionsOf`, the Team tab on the production record and the
Positions page at `/console/programme/positions`.

- **The credit is written first, in the same unit.** `addMember` calls core's `addCredit` and then
  inserts the team row; core's guarded insert refusing (a retired credit section) refuses the whole
  unit, so there is never a team row without its credit.
- **`credit_id` is not a foreign key.** The kit's `col.ref` has no "on delete set null", and core
  must stay free to delete a credit. The column holds the id as text; reads join on it and treat a
  missing credit as none. PD-09's daily job re-creates one.
- **`share_contact` is internal, not personal.** It is a switch the person sets, not words about
  them, and a not-null boolean cannot be cleared on erasure. PD-08 builds the switch.
- **Role words.** A per-character position credits the character's name; any other credits the
  position's "Credited as" words, or its name. A position with no credit section credits under
  Production team.
- **Duplicates.** The same person in the same position while current refuses with
  `productions.already-on-team`, checked through the account scope so a merged person is one person.
  `listTeam` shows a merged person once per position.
- **Facts.** Current means `joined_on` has come and `left_on`, if set, is today or later, on a
  production that is not cancelled and whose last performance ended less than core's
  `core.programme.team-standing-after` ago (or that has none).
- **Picker.** The Add person slide-over searches people through `/api/productions/<id>/team/people`
  under `productions.team.manage`, as Front of house's rota does, rather than the site-wide search.

## The workspace and the schedule (PD-05, PD-06)

Built: My productions at `/members/productions` (in the members' menu for holders of
`productions.team.view`), the workspace at `/members/productions/<slug>` with Overview, Team and
Schedule, then every `productions.workspace-tab` contribution, and the two points.

- **Not found, not forbidden.** A workspace someone may not see answers 404, so a production's
  team cannot be found out by guessing slugs. A renamed production's old slug redirects.
- **`task.view` is declared now**, because the schedule needs it (part 6); the team-member fact
  suggests it. Tasks themselves come later.
- **The schedule's window** is today to half a year ahead unless `from` and `to` are given, as
  theatre-local dates. Productions' own performances are a contribution to its own point, by show day.
- **A source's `label` is a translation key**, shown when that source fails; the screen names it
  above the schedule instead of drawing its entries as empty.
- **Workspace tabs' labels** are `<module>.workspace-tabs.<name>.label`, as record tabs' are.
- The Overview shows the leads as "who to ask" and the next three schedule entries; tasks and the
  latest show report join with their stories. The Team tab has no contact sheet until PD-08.

## Availability's groups (part 4)

- **Three contributions** to `availability.group`, one prefix each:
  - `productions.team:<production>`: the whole current team.
  - `productions.department:<production>:<department slug>`: one department of the team.
  - `productions.position:<production>:<position id>`: one position on the team.
  They live in `server/groups.ts` and `server/contributions/availability.group/`. Productions lists Availability in `uses`, so the groups appear only while it is on.
- **Members** are the current team (no leaving date) of a production that is neither cancelled nor withdrawn, as a subquery, with a merged person given as their survivor.
- **"Non-archived".** Core productions have no archived state. The picker and a person's own groups therefore take the team facts' reading of a current production: not cancelled or withdrawn, and within `core.programme.team-standing-after` of its last performance (or with none yet).
- **Who may plan.** A current lead on the production (the `productions.team-lead` fact), or a holder of `productions.team.manage` on it.
- **Listing.** A planner's picker lists every production with a current team they may plan for. A person's own groups name "The production's leads" as who plans for them.
- **Labels.** A team is the production's title; a department or position is the title and its name, such as "Hamlet: Lighting".
- **Tests.** `layers/productions/tests/integration/groups.test.ts`.

## Not built yet

- PD-07 (offer credited people), PD-08 (contact sheet), the PD-09 daily job, PD-10 (telling the
  person) and PD-42 (training requirements: the column exists, nothing reads it).
- The preset roles of part 6 (`production-lead`, `technical-manager`, `committee-member`).
- Tasks and templates, rights and licences, show reports.
