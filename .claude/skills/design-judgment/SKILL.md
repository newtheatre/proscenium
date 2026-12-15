---
name: design-judgment
description: Product-design judgment that keeps generated UI from looking "vibe coded": start from the user's why, apply Tesler's Law (the system absorbs complexity, not the user), purposeful onboarding and empty states, designing for the user's context instead of page-by-page, and forming an opinion (strong defaults, one primary path). Applied with Nuxt 4.7 + Nuxt UI 4.13. Use when planning a new feature, page or flow, choosing between navigation/overlay/inline patterns, designing forms, first-run and empty states, or when asked to make UI feel more polished or less generic.
paths: "layers/*/app/pages/**/*.vue, layers/*/app/components/**/*.vue, layers/*/app/layouts/**/*.vue, layers/*/app/composables/**, site/app/**/*.vue"
metadata:
  source: "Kole Jain, 'Why everyone can tell you're a vibe coder' (YouTube NHOCPS1G1xw, 2026-11-20): five principle headings; elaboration is this skill's own"
  also: "The further tells summarise the anti-pattern catalogue at impeccable.style/slop (pbakaus/impeccable, Apache-2.0); no files were copied"
  stack: "Nuxt 4.7, @nuxt/ui 4.13"
---

# Design judgment: invisible decisions

Generated UI is usually recognisable not because a component is wrong but because nobody made the invisible decisions: why this screen exists, who carries the complexity, what a new user sees first, whether the user has to leave their context, and what the product's opinion is. Make those decisions explicitly before writing markup. Pair with `scannable-ui` (layout) and `nuxt-ui` (component APIs).

## 1. Understand the "why" first

Before building, write down (in your plan, not the UI):

- **Who** uses this screen and **what job** they're doing.
- **The one question** they arrive with, and the **one action** they most likely take next.
- **What they did just before** and **what happens after** (where do they come from, where do they go).

Then: every element must serve that job. If you can't say why an element is there, remove it. Don't copy a pattern ("dashboards have 4 stat cards") without a reason it fits this user. If the why is unknown and the choice is expensive, ask the user instead of guessing.

## 2. Apply Tesler's Law: complexity moves, it doesn't vanish

Every task has irreducible complexity; decide that **the system** carries it, not the user.

| Instead of making the user… | Make the system… | Nuxt / Nuxt UI tool |
|---|---|---|
| type formats exactly | parse and format input | `UInputNumber`, `UInputDate`, `UInputTime`, `UPinInput`, `UInputTags` |
| pick from 200 options | search, suggest, remember recent | `USelectMenu` (searchable), `UInputMenu` (type or pick), `UCommandPalette` |
| fix errors after submit | validate inline from one schema | `UForm :schema` + `UFormField` with a Standard Schema shared with the server (`shared/utils/`) |
| clear a field by hand | offer a clear button + Esc | `UInput` `#trailing` slot with a `UButton` (only when it has a value) |
| configure before getting value | start with sensible defaults, configure later | defaults in `useState`/server; settings page optional |
| remember to save | autosave or persist drafts | debounced `$fetch` + `useCookie`/`useState` drafts, toast confirmation |
| re-enter known data | prefill from account, URL, previous choice | `useRoute().query`, `useState`, server session |
| recover from destructive mistakes | make actions undoable | `useToast().add({ actions: [{ label: 'Undo', onClick }] })` before committing, or soft delete |

Test: if a user could get it wrong, ask whether code could get it right for them.

## 3. Purposeful onboarding

Onboarding exists to get the user to their first real outcome, not to tour the UI.

- **Empty states are onboarding.** Every list, table and dashboard has a designed zero state: what this area is for, one primary action, optionally a sample/import. Use `UEmpty` with `icon`, `title`, `description` and `actions`. Never ship a bare "No data".
- **Show it with their data.** Prefer creating something real (a first project from a template, imported data) over explaining features.
- **Teach in context, once.** Point at a control when it becomes relevant, not in an upfront carousel. For a short guided walkthrough use `useTour` with a single `UPopover`; make it skippable, remember completion (`useCookie('tour-done')`), and keep it under ~4 steps.
- **Ask only what changes the experience.** Each onboarding question must alter what the user sees next; otherwise drop it or defer it to settings.
- **Progressive disclosure.** Advanced options behind `UCollapsible`/"More options", not on the first screen.

## 4. Design for the user's context, not page-by-page

Don't design screens in isolation. Design around what the user is holding in their head, and keep them in place.

| Need | Keep context with | Avoid |
|---|---|---|
| Peek at details of a row/item | `UPopover mode="hover"` preview card (+ `enable-touch`), or `USlideover` detail panel | navigating to a detail page and back |
| Quick edit | inline edit in the row, or `UModal` with the form | separate edit page for one field |
| Row actions | `UDropdownMenu` / `UContextMenu` on the row | a toolbar far from the item |
| Jump anywhere / power users | `UCommandPalette` + `defineShortcuts({ meta_k: … })` | deep menu trees |
| Filters, tabs, selection | state in the URL query (`useRoute().query` + `navigateTo({ query })`) so back/refresh/share keep it | component-only state that resets |
| Feedback after an action | `useToast()` near the user's attention, optimistic update | full page reload or redirect |
| Multi-step task | `UStepper` within one page, progress preserved | separate pages that lose input on back |

Also design the transitions: loading (`USkeleton` in the final layout's shape, not a spinner page), errors in place with retry (`UAlert` + `refresh()`), and what the user sees after success (where focus and scroll land).

## 5. Form an opinion

A product that offers every option has no opinion: and looks generated.

- **Pick defaults** and commit to them: one way to do the main task, settings only for genuine preferences.
- **One primary action per view** (`variant="solid" color="primary"`); everything else neutral/outline/ghost.
- **A deliberate visual identity** set once in `app/app.config.ts` (`ui.colors.primary`, a chosen `neutral` palette) and CSS variables (`--ui-radius`, fonts via `@theme`): not per-component overrides scattered around.
- **Write real copy.** Specific labels ("Invite teammate", "Export CSV") instead of "Submit", "Click here", "Manage". No lorem ipsum, no placeholder stats, no "Welcome back 👋" filler.
- **Avoid generic tells** (common in generated UI): gradient hero text and purple-to-blue gradients by default, every section in a bordered card, centered everything, emoji as icons, identical 3-column feature grids, decorative stat cards with invented numbers, multiple competing primary buttons, icons on every label. Use them only when there is a reason.
- **More tells, from Impeccable's catalogue**, most common on the public site and landing pages: a small kicker or eyebrow chip above every heading; a rounded-square icon tile stacked over each heading; numbered section labels ("01 Discover, 02 Design"); a hero of oversized metrics; grey text on a coloured fill; glass panels, neon glow on dark and radial halos; a hairline border under a wide soft shadow, or a hard offset shadow; a thick coloured stripe down one side of a card (the conformance check already refuses it); one font for everything at one weight, or an italic serif display on cream paper; pulsing dots, marquees and bouncy easing; buzzwords ("world-class", "seamless") and slogan cadence ("Not a feature. A platform."); the same spacing between every block. Each is a reason to look closer, not an automatic fault.
- **Say no.** If a requested element conflicts with the screen's job, flag it and propose the alternative rather than silently adding clutter.

## Workflow for a new feature or page

1. Write the why block (principle 1) in your plan.
2. List where complexity lives and move it into the system (principle 2).
3. Design the zero state and first-run path (principle 3).
4. Map the user's flow across screens: entry, peek, edit, act, confirm, exit: choose context-preserving patterns (principle 4).
5. Decide defaults, the primary action, and copy (principle 5).
6. Lay it out with `scannable-ui`; implement with `nuxt-ui` and `nuxt-app`.

Patterns with code (hover preview card, clearable search, slideover detail, URL-synced filters, undo toast, empty state, tour): [references/patterns.md](references/patterns.md).

## Checklist

- [ ] The screen's job, main question and next action are stated in the plan
- [ ] Inputs parse/format/validate for the user; one schema shared by form and API
- [ ] Every collection has a designed empty state with one action
- [ ] Details, edits and actions happen without losing context; filters live in the URL
- [ ] Loading, error and success states are designed in place
- [ ] Defaults chosen; one primary action; specific copy; no generic AI tells
