// Interface checks that need to know what a tag sits inside: a component's template read as a tree.
// Only the <template> block is read, so a generic such as ref<Row[]>() in the script is not a tag.

interface Tag { name: string, attrs: string, line: number, parent: Tag | null, children: Tag[], slot: string | null }

const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'col', 'area', 'base', 'wbr'])
/** Controls a person presses or types into, which a row's own link may not hold. */
const CONTROLS = new Set(['UButton', 'IconButton', 'RowActions', 'UCheckbox', 'USwitch', 'UDropdownMenu', 'ULink', 'NuxtLink', 'a', 'button', 'input', 'select', 'textarea', 'UInput', 'USelect', 'USelectMenu', 'URadioGroup'])
/** RecordListItem's slots drawn inside its link; `trailing` and `below` sit beside it. */
const INSIDE_LINK = new Set(['default', 'leading', 'name', 'description'])
const ROWS = new Set(['RecordListItem', 'SortableRow'])
const LISTS = new Set(['RecordList', 'SortableList'])
const HIDES_SKELETON = ['DataBoundary.vue']

/** Whether a tag names an attribute; words inside other attributes' values do not count. */
const has = (attrs: string, name: string) => new RegExp(`(^|\\s)[:@]?${name}(\\s|=|/|$)`).test(attrs.replace(/"[^"]*"|'[^']*'/g, '""'))
const slotOf = (attrs: string) => /(?:^|\s)(?:#|v-slot:)([\w-]+)/.exec(attrs)?.[1] ?? null

/** The block between the first <template> and the last </template>, and the lines before it. */
function templateBlock(source: string): { body: string, offset: number } | null {
  const start = source.search(/^<template\b/m)
  const end = source.lastIndexOf('</template>')
  if (start < 0 || end < start) return null
  return { body: source.slice(start, end + '</template>'.length), offset: source.slice(0, start).split('\n').length - 1 }
}

/** The tag a closing tag ends, so what follows sits in its parent. */
function closed(at: Tag, name: string): Tag {
  let open: Tag | null = at
  while (open && open.name !== name) open = open.parent
  return open?.parent ?? at
}

/** The template's tags as a tree, each with its line (from 1) and, for a <template #x>, its slot. */
export function parseTemplate(source: string): Tag {
  const root: Tag = { name: '#root', attrs: '', line: 0, parent: null, children: [], slot: null }
  const block = templateBlock(source)
  if (!block) return root
  let at = root
  for (const match of block.body.matchAll(/<(\/?)([A-Za-z][\w.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g)) {
    const [, closing, name, attrs, selfClosing] = match as unknown as [string, string, string, string, string]
    if (closing) {
      at = closed(at, name)
      continue
    }
    const tag: Tag = { name, attrs, line: block.offset + block.body.slice(0, match.index).split('\n').length, parent: at, children: [], slot: name === 'template' ? slotOf(attrs) : null }
    at.children.push(tag)
    if (!selfClosing && !VOID.has(name)) at = tag
  }
  return root.children[0]?.name === 'template' ? root.children[0] : root
}

function* every(tag: Tag): Generator<Tag> {
  for (const child of tag.children) {
    yield child
    yield* every(child)
  }
}

/** The slot of `row` a tag is drawn in, or null when it is not inside that row. */
function slotWithin(tag: Tag, row: Tag): string | null {
  let slot = 'default'
  for (let at: Tag | null = tag.parent; at; at = at.parent) {
    if (at === row) return slot
    if (at.name === 'template' && at.slot && at.parent === row) slot = at.slot
  }
  return null
}

type Problem = { line: number, problem: string }
const isLinkedRow = (t: Tag) => ROWS.has(t.name) && (has(t.attrs, 'to') || has(t.attrs, 'on-select') || has(t.attrs, 'select'))

/** A control drawn inside a row's own link. */
function rowProblems(tags: Tag[]): Problem[] {
  return tags.filter(isLinkedRow).flatMap(row => [...every(row)]
    .filter(inner => CONTROLS.has(inner.name) && INSIDE_LINK.has(slotWithin(inner, row) ?? ''))
    .map(inner => ({ line: inner.line, problem: `a ${inner.name} inside a row that is itself a link, which nests one control in another; put it in the row's #trailing slot, or make the row plain` })))
}

/** A list that is a section's only content and says `flush`, which PageSection gives it already. */
function sectionProblems(tags: Tag[]): Problem[] {
  return tags.filter(t => t.name === 'PageSection').flatMap((section) => {
    const body = section.children.filter(c => !(c.name === 'template' && c.slot && c.slot !== 'default'))
    const only = body.length === 1 ? body[0]! : null
    return only && LISTS.has(only.name) && /(^|\s)flush(\s|\/|$)/.test(only.attrs.replace(/"[^"]*"|'[^']*'/g, '""')) ? [{ line: only.line, problem: `a ${only.name} that is all of a PageSection and says flush, which it is already; drop flush` }] : []
  })
}

function hiddenFromReaders(tag: Tag): boolean {
  for (let at: Tag | null = tag; at; at = at.parent) if (has(at.attrs, 'aria-hidden')) return true
  return false
}

export function templateProblems(name: string, source: string): Problem[] {
  const tags = [...every(parseTemplate(source))]
  const skeletons = HIDES_SKELETON.includes(name) ? [] : tags.filter(t => t.name === 'USkeleton' && !hiddenFromReaders(t))
  return [
    ...rowProblems(tags),
    ...sectionProblems(tags),
    ...skeletons.map(t => ({ line: t.line, problem: 'a USkeleton that screen readers read out; put aria-hidden="true" on it or on what holds it, and say "Loading" once in words (DataBoundary does both)' })),
  ].sort((x, y) => x.line - y.line)
}
