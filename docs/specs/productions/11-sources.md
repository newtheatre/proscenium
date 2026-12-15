# Sources

Read on 23 November 2026, repository newtheatre/proscenium at branch `next` (commit cf7907e1).

## Plans and briefs

| Source | Used for |
| --- | --- |
| [Proscenium: the plan beyond what is built](https://claude.ai/artifact/Ncea8wJY5z2sdaA89cigQk), Overview, "The third round of specifications" and Other unbuilt plans | The split of production management into Productions and Rehearsals; the scope line |
| Shared brief, /mnt/project-files/third-round-specs/brief.md | Format, rules, the fifteen specs and what each leans on |
| Reports' figures contract, /mnt/project-files/third-round-specs/reports-measure-contract.md | `core.measure`, `readMeasure`, `reports.report` |
| `docs/design-paper/04-2-module-catalogue.md`, Production management and Reports | The original list: team, auditions, rehearsals, tasks, budget, rights, risk assessments, show reports; returns to rights holders |

## Specifications and built code

| Source | Used for |
| --- | --- |
| `docs/specs/foundations/02-3-abilities-registry.md`, `02-4-data-class-registry.md`, `06-interface-to-other-modules.md` (Index of id prefixes) | Ability, fact and record type formats; data classes and erasure; prefix uniqueness |
| `docs/specs/core-domain-and-public-site/07-settings-and-abilities.md` | `core.production-team` and the note that a production module may declare finer facts |
| `docs/specs/front-of-house/02-scope-and-glossary.md`, `03-data-model.md`, `05-interface-to-other-modules.md`, `10-questions-for-matt.md` | Show report out of Front of house's scope; the timings table; the night report pattern; FH-36 and question 7 |
| `docs/specs/identity/07-settings-and-abilities.md` | The fifteen preset roles |
| `layers/core/server/db/domain.ts` | `core_productions` (kinds own, visiting, hire, event), `core_production_credits` (visibility public, members, hidden), `core_performances` |
| `layers/core/server/facts/production-team.ts` | How core's team fact is worked out |
| `layers/core/module/points.ts`, `layers/core/server/points/*.ts` | `core.record-tab`, `core.record-fact`, `core.record-check`, `core.list-column`, `core.change-guard`, `core.upcoming` shapes |
| `layers/core`, `layers/box-office` (announce calls) | Event names: `core.production.published`, `core.performance.*`, `box-office.performance.opened` |

## Agreements with other threads (23 November 2026)

| Thread | Spec doc |
| --- | --- |
| Specify Rehearsals | [Rehearsals spec](https://claude.ai/artifact/KnDcgzA7Eoa1QF3bk9GCX7) |
| Specify Governance | [Governance spec](https://claude.ai/artifact/FsJ5BaSC59qRnHBbE6x78V) |
| Specify Budgets and claims, Companies, Programme planning, Reports, Inventory, Festival-ready changes | By message; their docs carry the matching side |
