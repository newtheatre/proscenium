# Project skills

Three sets: the Nuxt and Nuxt UI skills, a set of interface-quality skills for accessibility, copy
and phone screens, and a set of engineering skills for testing, debugging, reviewing, design and
planning. The repository's own rules in `CLAUDE.md`, `CONTRIBUTING.md` and
`docs/kit/` win wherever any skill says something different.

## Nuxt 4.7 and Nuxt UI 4.13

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
go and how loud they are, `better-accessibility` and `better-writing` (below) hold the screen to WCAG
2.2 AA and to plain, useful copy, `nuxt-ui`, `nuxt-app` and `nuxt-server` decide how to implement it,
and `ui-review` checks the result against all of them. `/break` and `/viewport-audit` then check what
only rendering shows.

### Sources

- Nuxt docs at tag v4.7.1 and Nuxt UI docs and skill at tag v4.13.1.
- Kole Jain, "The secret behind weirdly perfect UI designs" and "Why everyone can tell you're a vibe
  coder" (YouTube). `design-judgment`'s detail under each heading is the skill author's own elaboration.

### Updating

When Nuxt or Nuxt UI moves a minor version, check the version notes in each skill's `metadata`. To
refresh `nuxt-ui`, take the skill from the `nuxt/ui` repository at the new tag and put this
repository's `paths` line back.

## Interface quality

Five skills taken on 10 December 2026: four from [jakubkrehel/skills](https://github.com/jakubkrehel/skills)
at commit `d845f35` and one from [emilkowalski/skills](https://github.com/emilkowalski/skills) at commit
`5feb474` (both MIT, see each skill's `LICENSE.md`). Skills marked *by name* never load on their own.

| Skill | Use it for |
| --- | --- |
| `better-accessibility` | Keyboard, focus, accessible names, forms, announcements, motion and zoom against WCAG 2.2 AA. Loads on pages, components and layouts. |
| `better-writing` | Labels, errors, empty states and confirmations: verb-first buttons, errors that say what to do next, one word per thing. Loads on catalogues and screens. |
| `viewport-audit` (by name) | Sweeps every route from 320px to 1920px in the gallery build with Playwright, repairs overflow without hacks, and leaves an overflow test in `tests/e2e/`. |
| `break` (by name) | Renders one component under worst-case content (long names, huge counts, nothing at all, a phone-width box) on a throwaway gallery page and reports what broke. |
| `mobile-native` | The platform fixes for phones: hover on touch, tap highlight, `dvh`/`svh`, input zoom, overscroll, safe areas. Loads on layouts and the theme. |

### What changed from upstream

- Each skill gained an "In this repository" section that comes first: Nuxt UI and the kit already do
  much of the widget, form and theme work; catalogues, plurals (`<key>.one`), `useDates` and
  `useMoneyText`; the gallery build and its `X-Test-Actor` sign-in for anything that renders;
  browser tests on CI only.
- Sibling skills from the same collections that are not installed here are mapped to the ones that are
  (`better-layout` and `better-typography` to `scannable-ui`, `better-interface` and `interface-review`
  to `ui-review`, `variant` and `state-machine` to `prototype`).
- American spellings in prose were changed to British, em dashes were removed, Codex
  `agents/openai.yaml` files were left out, and `mobile-native` lost its canned greeting.

### Folded into the Nuxt skills instead of installed

- `scannable-ui` rules 13 and 14, from `better-layout`: space between groups at least twice the space
  inside them; `min-w-0` on text, `shrink-0` on icons and controls, `minmax(0,1fr)` tracks, logical
  spacing utilities.
- `ui-review`: Accessibility and Copy sections pointing at the two skills above, and from
  `interface-review` the Introduced, Regression and Pre-existing tags for a diff and the habit of
  reading removed lines.
- `design-judgment`: a second list of generated-UI tells, summarised from Impeccable's catalogue
  (impeccable.style/slop). Nothing from Impeccable was copied or installed.

### Not taken, and why

- Emil Kowalski's animation skills (`animate`, `choreograph`, `review-animations` and the rest), his
  `prototype` and `break-ui`: built around React and Motion, and a console needs little motion; the
  engineering set's `prototype` and Krehel's `break` cover the rest.
- Krehel's `better-colors`, `better-typography`, `better-ui` and `better-motion`: Nuxt UI's theme and the
  brand settings own colour, type and motion here, and `better-typography` asks for em dashes.
  `better-layout` and `interface-review` were folded in (above). `variant`, `state-machine`,
  `explain-interface`, `build-design`, `upskill` and `afk`: covered by `prototype`, not needed, or at odds
  with how branches and pull requests work here.
- Impeccable: its installer adds hooks to `.claude/settings.json`, downloads a binary on first use and
  sends telemetry by default, and its 24 commands overlap everything above.

## Engineering skills

Twelve skills from [mattpocock/skills](https://github.com/mattpocock/skills) (MIT, see each skill's
`LICENSE.md`), taken at commit `1fffdf0` on 9 December 2026. Skills marked *by name* never load on
their own: type `/<name>` to use them.

| Skill | Use it for |
| --- | --- |
| `tdd` | Building or fixing test-first in vertical slices, at agreed seams (route-level integration tests by default here). |
| `diagnosing-bugs` | Hard bugs and slow paths: build a tight red loop first, then ranked hypotheses, then the fix with a regression test. |
| `review-branch` | Reviewing a branch or PR against `origin/next` on two separate axes: the repository's standards and the spec it implements. Renamed from upstream's `code-review` so it does not shadow the built-in `/code-review`. |
| `codebase-design` | Reference vocabulary for deep modules, seams and adapters; used by the skills below and by refactor work. |
| `improve-codebase-architecture` (by name) | A refactor or simplicity pass: find shallow modules in the hot spots, report them as an HTML page, then talk one through. |
| `domain-modeling` | Sharpening terms and recording decisions while designing, in the shared glossary and decision records. |
| `grilling` | Stress-testing a plan or design with rounds of numbered questions, each with a recommended answer. |
| `grill-me` (by name) | Shortcut for `grilling`. |
| `grill-with-docs` (by name) | `grilling` plus `domain-modeling`: interview and record terms and decisions as they settle. |
| `prototype` | Throwaway answers to a design question: a clickable logic demo, or several UI variants on the real page behind `?variant=`. |
| `research` | Primary-source research by a background agent, written up as Markdown in `docs/`. |
| `writing-for-agents` | Writing or editing a skill, `CLAUDE.md` or `AGENTS.md`. |

### What changed from upstream

- Upstream's `GLOSSARY.md` and `docs/adr/` are mapped to this repository's homes: the shared glossary in
  `docs/design-paper/12-build-backlog-and-glossary.md`, decisions in `docs/design-paper/08-decisions.md`
  and each layer's spec in `docs/specs/<module>/`.
- `tdd`, `diagnosing-bugs`, `review-branch`, `prototype`, `research` and `codebase-design` gained a short
  section naming this repository's test tiers, specs, standards and the two meanings of "module".
- American spellings in prose were changed to British. Codex `agents/openai.yaml` files were left out.

### Not taken, and why

- `to-spec`, `to-tickets`, `wayfinder`, `triage`, `implement`, `implement-spec`, `setup-matt-pocock-skills`:
  built around an issue tracker configured by the setup skill; work here is planned in `docs/specs/` and
  driven from project threads.
- `pr`: the repository has its own pull request template.
- `handoff`, `ask-matt`, `retro`, `teach`, `to-questionnaire`, `wait-what`, `wizard`: personal workflow
  helpers that add little here; `wizard` walks a person through provisioning, and nobody deploys by hand.
- `git-guardrails-claude-code`, `setup-pre-commit`: `.claude/settings.json` hooks already guard commands
  and lint each edit.
- `migrate-to-shoehorn`, `scaffold-exercises` and the `in-progress` folder: unrelated or unfinished.

### Updating

Compare against the upstream repository, copy the changed files over, then put back each skill's
"In this repository" lines and the mappings above.
