---
name: ui-review
description: Review Vue pages/components in this Nuxt 4.7 + Nuxt UI 4.13 project against the scannable-ui, design-judgment, better-accessibility, better-writing, nuxt-ui and nuxt-app rules, and report prioritized findings with concrete fixes. Use when the user asks to review, audit, critique or polish a UI, or runs /ui-review with a file, folder or route.
argument-hint: "[file | folder | route] (defaults to files changed in git)"
allowed-tools: Read Grep Glob Bash(git diff *) Bash(git status *) Bash(git show *) Bash(git log *)
metadata:
  stack: "Nuxt 4.7, @nuxt/ui 4.13"
---

# UI review

Target: `$ARGUMENTS`. If empty, review the `.vue` files changed in `git status` / `git diff --name-only`. If a route is given (e.g. `/projects/[id]`), map it to the `app/pages/` folder of the layer that owns it (`layers/<id>/app/pages/`, or `site/app/pages/`) and include its layout and the components it renders.

## Steps

1. Read the target files and the components they use. Read `layers/core/app/app.config.ts` and `layers/core/app/assets/css/main.css` for theme context, and `docs/kit/interface.md` for the kit's page types and components.
2. Infer the screen's job: who uses it, the question they arrive with, the next action. State it in one line at the top of the report. If it can't be inferred, say so: that is itself finding #1.
3. Walk the checklist below. For each issue record: file:line, rule, why it hurts scanning or the user's task, and the fix (Nuxt UI component/prop or class change).
   When the target is a diff (the default), tag each finding **Introduced** (new in the change), **Regression** (the change removed something that worked) or **Pre-existing** (in a touched file, untouched by the change), and report at most three pre-existing ones. Read the removed lines too: a removed `aria-label`, focus style, `t()` call replaced by a literal, empty state or `motion-reduce` guard is a regression signal. Look one hop out: a changed kit component is reviewed through up to five of the screens that use it.
4. Prioritise: **Blocking** (broken state handling, hydration risk, accessibility failures, wrong data fetching), **High** (hierarchy/structure problems that slow the main task), **Polish** (alignment, copy, consistency).
5. Do not edit files unless the user asked for fixes. When asked, fix Blocking and High first, one file at a time.

## Checklist

**This repository first** (CLAUDE.md, `docs/kit/interface.md`; these win over the generic rules below)
- Kit component first, then Nuxt UI, then new markup: pages are `PageList`, `PageForm`, `PageSettings`, `PageRecord`, `PageSteps`, `PageHome` or `PageLive` inside `PageFrame`; lists are `RecordList`/`TableOrList`; empties are `EmptyState`
- Every user-facing string through `t()` with a key in the module's `i18n/en-GB.json`; British English; no em dashes
- Money through `useMoneyText()`; dates through `useDates()`/`today()`, never `new Date()` arithmetic or a hand-made `Intl` formatter
- No policy numbers as literals; a component over about 300 lines or with a nameable block is split; screen logic lives in a composable
- Server routes use the kit's `defineRoute` (not `nuxt/server` handlers) and commit through the unit of work
- `bun run check:conformance` must stay clean after any fix


**Structure & scanning** (scannable-ui)
- Shared left/right edges; numbers/amounts/dates right-aligned with `tabular-nums`; centre only for low-priority content
- Fixed-width leading column in list rows; consistent control sizes per row
- Reading content width-constrained (`UContainer`, `max-w-*`)
- Dense content grouped with headings; avatars/icons/badges as recognisers
- No nested bordered containers; `UCard` only for independent objects
- Emphasis by demoting neighbours; exactly one solid primary button per view
- Defaults muted, non-defaults highlighted; current values visible
- Unchecked/resting states don't look active
- No redundant helper text or tooltips; icons only where universal or labelled

**Product judgment** (design-judgment)
- Screen job evident; every element earns its place
- System absorbs complexity: parsing/formatting inputs, inline validation with a shared schema, clear buttons, sensible defaults, undo for reversible actions
- Designed empty state (`UEmpty`) with one action for every collection
- Details/edits without losing context (popover preview, slideover, inline edit, dropdown row actions); filters/tabs/selection in the URL query
- Loading (`USkeleton` in final shape), error-with-retry and success states designed in place
- Specific copy; no generic generated-UI tells (gradient text, everything carded, centered everything, emoji icons, fake stats, competing primaries)

**Accessibility** (better-accessibility; WCAG 2.2 AA)
- Every control has an accessible name that contains its visible label; icon-only buttons have an `aria-label` through `t()`
- No clickable `div`/`span` or hand-built dropdown, dialog or tabs where a Nuxt UI component exists
- Every flow completes by keyboard; focus lands sensibly after an overlay closes or the route changes
- Status never carried by colour alone; errors sit beside their fields through `UFormField`
- Targets at least 24px (48px in live mode, which the shell already sets); drag has a button alternative
- Live regions for results that appear without a focus move; toasts with an action are not the only route to it

**Copy** (better-writing)
- Buttons start with a verb and name the object ("Delete production", not "OK"); confirmations name the act and what it costs (`useConfirm`), reversible acts offer Undo (`useUndo`)
- Errors say what to do next; no "Oops", no "successfully", no exclamation marks
- One word per thing across the module's catalogue; sentence case; toggles describe the ON state
- Plurals through `<key>.one`; numbers that are policy come from settings as `{params}`

**Nuxt UI correctness** (nuxt-ui)
- App wrapped in `UApp`; semantic colors only (`text-muted`, `bg-elevated`, `border-default`…): flag raw palette classes like `text-gray-500`, `bg-blue-600`
- Right component for the job (Modal vs Slideover vs Popover vs Tooltip; Select vs SelectMenu vs InputMenu; Toast vs Alert)
- Inputs wrapped in `UFormField` with `name` matching the schema; forms use `UForm :schema :state`
- Overrides via `ui`/`class` props or `app.config.ts`, not deep CSS selectors; no duplicated default classes
- Icons as `i-lucide-*`; icon-only buttons have `aria-label`; no interactive content inside `UTooltip`

**Nuxt correctness** (nuxt-app / nuxt-server)
- Initial data via `useFetch`/`useAsyncData`, never bare `$fetch` in setup; explicit keys in shared composables
- `status`/`error` handled; shallow `data` mutated by replacement
- No browser APIs or random/time values in SSR render path; no module-level `ref` state
- Distinct page title; `NuxtLink`/`to` for navigation; `useHeadSafe` for user content
- No `app/` ↔ `server/` cross-imports; server handlers use `nuxt/server` imports and validate input

## Report format

```
## UI review: <target>
Screen job: <one line>

### Blocking
1. app/pages/projects/[id].vue:42: <rule>. <why>. Fix: <specific change>.

### High
…

### Polish
…

### What's working
- <2–4 things to keep>
```

Keep it to the 10 to 15 most valuable findings. Quote at most one short code line per finding. For a diff, put the tag after the location (`file:line [Introduced]`).

## Going further

This review reads code. For what only rendering shows, suggest the by-name tools rather than guessing: `/break` for one component under worst-case content, `/viewport-audit` for a page at every width from 320px, and `mobile-native` for fixes that only show on a phone.
