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

## Not built yet

- PD-05 and PD-06 (My productions, the workspace and the schedule) come next, in their own pull
  request, with the `productions.schedule-entry` and `productions.workspace-tab` points.
- PD-07 (offer credited people), PD-08 (contact sheet), the PD-09 daily job, PD-10 (telling the
  person) and PD-42 (training requirements: the column exists, nothing reads it).
- The preset roles of part 6 (`production-lead`, `technical-manager`, `committee-member`).
- Tasks and templates, rights and licences, show reports.
