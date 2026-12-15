# Sources

Read on 23 November 2026, `next` at merge of pull request 654.

## Repository (newtheatre/proscenium)

| File | Used for |
| --- | --- |
| `docs/design-paper/04-2-module-catalogue.md` | Governance's catalogue entry, "Elections and votes for members" |
| `docs/specs/foundations/02-formats.md`, `02-3-abilities-registry.md`, `02-4-data-class-registry.md` | Naming rules, the four mechanisms, ability fields, data classes, table options |
| `docs/kit/README.md` | Tables, account scope and merges, routes, core's services (`notify`, files), unit of work, events, facts with holders, requirements |
| `docs/specs/identity/07-settings-and-abilities.md` | The fifteen preset roles, year-end expiry |
| `docs/specs/front-of-house/03-data-model.md`, `07-settings-and-abilities.md`, `08-stories.md`, `09-tests.md` | Model of tone and layout |
| `layers/membership/module.ts`, `server/facts/voter.ts`, `server/memberships.ts`, `content/policies/membership/voting.md` | The built `membership.voter` fact, its holders resolver and qualifying period (MEM-09) |
| `layers/awards/module.ts` | Awards' nominations through the form builder; why Awards keeps the committee's vote |
| `layers/core/server/identity/year-end.ts` | `core.organisation.year-end` |

## Project

- Map doc [Proscenium: the plan beyond what is built](https://claude.ai/artifact/Ncea8wJY5z2sdaA89cigQk), Overview tab, "The third round of specifications": Elections split from Governance.
- Shared brief `/mnt/project-files/third-round-specs/brief.md`.
- Reports' figures contract `/mnt/project-files/third-round-specs/reports-measure-contract.md`.
- Boundary agreed with the Specify Governance thread, 23 November 2026: subject kind `governance.post`, `governance.posts.nextTerm`, `governance.post.vacant`, prefixes `gvp` and `gvt`.
- Project memory: awards proposal, membership spec, NNT membership facts.

## Outside references (not opened in this round)

- The Scottish Local Government Elections Order 2007, schedule 1, rules for counting votes under STV. To be read in full and cited by page when EL-09 is built.
- Published ward ballot data and stage results from the 2022 Scottish local elections, for the reference tests. Which wards is chosen at build time.
- Re-open nominations as practised in UK students' union elections, from general knowledge; to be checked against the University of Nottingham Students' Union's own election rules if NNT answers question 1 with D.
