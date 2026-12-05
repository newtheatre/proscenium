# Project skills: Nuxt 4.7 and Nuxt UI 4.13

Six skills that load on their own when an agent works on matching files (`paths`) or tasks
(`description`). The `paths` were changed from a plain `app/` and `server/` project to this
repository's `layers/<id>/` and `site/` layout, and em dashes were replaced to follow the writing rule.
The repository's own rules in `CLAUDE.md`, `CONTRIBUTING.md` and `docs/kit/` win wherever a skill
says something different.

| Skill | Loads for | Covers |
| --- | --- | --- |
| `nuxt-ui` | `.vue` files, theme files | The official Nuxt UI skill from `nuxt/ui` at v4.13.1 (MIT, see its `LICENSE.md`): components, theming, forms, layouts, recipes. |
| `nuxt-app` | `layers/*/app/**`, `site/app/**`, config | Nuxt 4.7 app rules: data fetching, `useState`, hydration, route rules, SEO, errors, accessibility. |
| `nuxt-server` | `layers/*/server/**`, `shared/**` | General Nuxt and h3 server behaviour. Routes here use the kit's `defineRoute`, not `nuxt/server` handlers. |
| `scannable-ui` | pages, components, layouts | Edges and alignment, grouping, emphasis through contrast, cards only when earned, visible states. |
| `design-judgment` | pages, components, layouts, composables | The user's why, Tesler's law, purposeful onboarding, designing for context, forming an opinion. |
| `ui-review` | `/ui-review [file, folder or route]` | Audits a screen against all of the above and the kit rules, and reports prioritised findings with fixes. |

How they fit: `design-judgment` decides what to build and the flow, `scannable-ui` decides where things
go and how loud they are, `nuxt-ui`, `nuxt-app` and `nuxt-server` decide how to implement it, and
`ui-review` checks the result.

## Sources

- Nuxt docs at tag v4.7.1 and Nuxt UI docs and skill at tag v4.13.1.
- Kole Jain, "The secret behind weirdly perfect UI designs" and "Why everyone can tell you're a vibe
  coder" (YouTube). `design-judgment`'s detail under each heading is the skill author's own elaboration.

## Updating

When Nuxt or Nuxt UI moves a minor version, check the version notes in each skill's `metadata`. To
refresh `nuxt-ui`, take the skill from the `nuxt/ui` repository at the new tag and put this
repository's `paths` line back.
