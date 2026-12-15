---
name: scannable-ui
description: Layout and visual-hierarchy rules for making screens scannable: shared edges and alignment, grouping instead of whitespace, emphasis through contrast, cards only when they earn it, visual language over text, clear checked/unchecked states: applied with Nuxt UI 4.13 components and semantic Tailwind classes. Use when building or restyling any page, list, table, settings panel, dashboard, form or card layout in app/, or when a screen "feels off", cluttered or hard to scan.
paths: "layers/*/app/pages/**/*.vue, layers/*/app/components/**/*.vue, layers/*/app/layouts/**/*.vue, site/app/**/*.vue"
metadata:
  source: "Kole Jain, 'The secret behind weirdly perfect UI designs' (YouTube neE6wOuBIP8, 2026-09-20)"
  stack: "Nuxt 4.7, @nuxt/ui 4.13"
---

# Scannable UI: edges, groups, contrast

People rarely read a screen top to bottom. They arrive with a question ("which invoice failed?", "where's the dark-mode setting?") and scan for the answer. Every rule below exists to make that scan fast. A receipt is the model: labels on the left edge, numbers on the right edge, centre reserved for things nobody reads closely.

Implementation rules come from the `nuxt-ui` skill (semantic colors, `ui` prop, one solid primary per view). This skill decides *where things go and how loud they are*.

## The 14 rules

### Structure

1. **Design in edges, not empty space.** Before adding anything, name the edges content can attach to (left text edge, right value edge, header baseline). Never fill a gap with more content; align to an existing edge or remove the gap.
   - Text and labels: left-aligned. Numbers, amounts, dates in columns, row actions: right-aligned with `tabular-nums`. Centre only for low-importance content (empty states, footers, hero statements).
   - In `UTable` set alignment per column: `meta: { class: { th: 'text-right', td: 'text-right tabular-nums' } }`.

2. **Controls sit on the edges too.** Buttons, avatars and toolbar actions share one line with the content they act on: e.g. a page title on the left and its actions in `UPageHeader`'s `links` / `UDashboardNavbar`'s `#right` slot on the right edge. Same `size` for every control in a row. If a button doesn't fit an edge, first try removing content; second, create a new edge (a toolbar row via `UDashboardToolbar`). Don't hide primary actions in a `UDropdownMenu` just to tidy up: overflow menus are for *secondary* actions.

3. **Each row builds the edge for the next.** In lists, give the leading element (icon, avatar, checkbox) a fixed width so every title starts on the same x. Use `UUser` (avatar + name + description) or a fixed `size-*` icon column. If you enlarge the leading element, add a description sub-line so the row's height matches it and the text edge survives.

4. **Don't stretch to full width.** Lines that run edge-to-edge keep alignment but lose structure. Constrain reading content with `UContainer` (or `max-w-2xl` / `max-w-3xl` for forms and settings) and put it inside `UDashboardPanel`'s body or `UPage`.

### Density

5. **Density is a grouping problem, not a whitespace problem.** Adding padding to a dense screen just makes it longer. Group instead: by date ("Today", "This week"), status, owner or type, with a small `text-xs font-medium text-muted uppercase` heading or a labelled `USeparator`. Add recognisers that are faster than words: `UAvatar`/`UAvatarGroup` for people, status `UBadge`s, icons.

6. **Cards are a starting point, not the default.** A card gives four free edges, but nested containers (card in card, bordered panel in bordered section) create stacked borders and corners that add nothing. Rules:
   - Never nest `UCard` inside `UCard` or inside another bordered container.
   - Prefer one column with a single vertical edge, rows separated by `divide-y divide-default`, and sections separated by headings.
   - Use `UCard`/`UPageCard` when items are genuinely independent objects (a grid of projects, pricing plans), not to wrap every form section.

### Hierarchy

7. **Emphasis comes from contrast with the surroundings.** To make one thing stand out, *lower everything around it*: `text-muted`/`text-dimmed`, `variant="ghost"` or `"outline"`, `color="neutral"`: rather than adding more bold, size or color to the target. One `variant="solid" color="primary"` button per view.

8. **Defaults are quiet; changes are loud.** In settings and filters, values still at their default render muted (`text-muted`, `color="neutral" variant="outline"`); non-default values get color (`color="primary" variant="soft"`). Show the current value instead of only a label ("Theme · System" rather than a bare "Theme ›").

9. **State must be visible by shape and color.** Unchecked = thin outline, no fill, no icon. Checked = filled with a check. Never style a control so its resting state looks "on" (e.g. several identical filled chips or blue checkboxes at rest). Use Nuxt UI's `UCheckbox`, `USwitch`, `UToggleGroup`, `URadioGroup` with their default states; don't recolor their unchecked state.

### Language

10. **Use visual language before text.** Prefer a recognisable icon, color or chart over a sentence: status as `UBadge` with semantic color, progress as `UProgress`, trends as `UChart`, file types as icons (`i-lucide-*`). Universal icons (home, search, trash, settings) need no label; ambiguous icons get a `UTooltip` and an `aria-label`.

11. **Don't over-explain.** Every helper text, comparison and tooltip costs reading time. Delete text the layout already communicates. Tooltips are a last resort (hidden until hover, unavailable on touch): position and grouping should make meaning obvious first. `UFormField` `help`/`hint` only when the input is genuinely ambiguous.

12. **Tags and highlights organise.** Category `UBadge`s, colored links and filter chips give hierarchy *and* replace hidden menus: a visible `UToggleGroup` or row of toggleable badges beats a "Filter ▾" dropdown for 2–6 options.

### Real content

13. **Space says what belongs together.** The gap between groups is at least twice the gap inside a group (`gap-2` inside, `gap-4` or more between). Reach for space first, then a background, and a dividing line last.

14. **Text shrinks; icons and controls don't.** A text child of a flex row takes `min-w-0` (with `truncate` or `line-clamp-*` where one line is meant); icons, avatars and buttons beside it take `shrink-0`; grid tracks that hold text are `minmax(0,1fr)` (`grid-cols-[minmax(0,1fr)_auto]`). Use the logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `text-start`) rather than left and right. Long names, titles and amounts are normal here: `/break` shows what a component does with them, and `/viewport-audit` what a page does at every width.

## Workflow when building a screen

1. Write the user's main question for this screen in one line (as a comment in the PR/summary, not in the UI).
2. List the content; delete anything that doesn't help answer that question.
3. Pick the edges: left text edge, right value/action edge, header line.
4. Group the content (date, status, owner, type) and choose the recogniser for each group (avatar, icon, badge).
5. Choose containers last: single column + dividers first; cards only for independent objects.
6. Set emphasis by demoting neighbours; confirm exactly one solid primary action.
7. Run the checklist below.

Code patterns (receipt summary, list rows, grouped feed, settings panel, aligned table, filter chips): [references/patterns.md](references/patterns.md).

## Checklist

- [ ] Every element sits on a shared left or right edge; numbers right-aligned with `tabular-nums`
- [ ] Row leading elements have a fixed width; titles start at the same x
- [ ] Reading content is width-constrained
- [ ] Dense lists are grouped with headings; people have avatars
- [ ] No nested bordered containers; cards only for independent objects
- [ ] One solid primary button; emphasis created by muting neighbours
- [ ] Defaults muted, non-defaults colored; current values visible
- [ ] Unchecked states look unchecked
- [ ] Icons/badges/charts replace text where meaning is universal; no redundant helper text or tooltips
- [ ] Gaps between groups at least twice the gaps inside them
- [ ] Text children `min-w-0`, icons and controls `shrink-0`; logical (`ms-`, `ps-`, `start`) spacing
- [ ] Only semantic color classes (`text-muted`, `bg-elevated`, `border-default`…), no raw palette colors
