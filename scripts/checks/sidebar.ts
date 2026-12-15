// The console sidebar's rules (UI-42): an area is declared in its entries' group, a module lists
// at most five everyday entries in a group, set-up sits behind the cog, and a label is used once.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../lib/paths.ts'
import type { Loaded } from '../lib/load.ts'
import { areaLabelKey, entryLabelKey, type NavigationAreaDecl, type NavigationEntry } from '../../layers/core/shared/navigation.ts'

/** The most everyday entries one module may list in one console group before they become an area's tabs. */
const ENTRIES_PER_MODULE = 5 // not-policy: the console's own rule, not a theatre's choice

type Entry = NavigationEntry & { label?: string }
interface Declared { root: string, id: string, entries: Entry[], areas: NavigationAreaDecl[], text: Record<string, string> }

export function catalogue(root: string): Record<string, string> {
  const file = join(ROOT, root, 'i18n/en-GB.json')
  if (!existsSync(file)) return {}
  const partsDir = join(ROOT, root, 'i18n/en-GB')
  const parts = existsSync(partsDir) ? readdirSync(partsDir).filter(f => f.endsWith('.json')).map(f => join(partsDir, f)) : []
  return Object.assign({}, ...[file, ...parts].map(f => JSON.parse(readFileSync(f, 'utf8')) as Record<string, string>))
}

function declared(modules: Loaded[]): Declared[] {
  return modules.map((m) => {
    const contributes = (m.manifest.contributes ?? {}) as Record<string, unknown[]>
    return {
      root: m.found.root,
      id: m.manifest.id as string,
      entries: ((contributes['core.navigation'] ?? []) as Entry[]).filter(e => e.menu === 'console'),
      areas: (contributes['core.navigation-area'] ?? []) as NavigationAreaDecl[],
      text: catalogue(m.found.root),
    }
  })
}

/** An entry's area is declared by some module, in the entry's own group. */
export function checkAreas(modules: Loaded[]): string[] {
  const all = declared(modules)
  const groups = new Map(all.flatMap(m => m.areas.map(a => [a.id, a.group] as const)))
  const problems: string[] = []
  for (const m of all) {
    for (const e of m.entries.filter(e => e.area)) {
      const group = e.group ?? m.id
      if (!groups.has(e.area!)) problems.push(`${m.root}: core.navigation ${e.id} names the area "${e.area}", which no module declares in core.navigation-area`)
      else if (groups.get(e.area!) !== group) problems.push(`${m.root}: core.navigation ${e.id} is in the group "${group}" but its area "${e.area}" is in "${groups.get(e.area!)}"; give the entry the area's group`)
    }
  }
  return problems
}

function setUpInSidebar(m: Declared): string[] {
  return m.entries.filter(e => !e.unlisted && e.section === 'setup')
    .map(e => `${m.root}: ${e.id} is a set-up screen in the console sidebar; make it a tab of the module's page in Admin (to: '/admin/modules/${m.id}/...'), which the cog opens`)
}

function tooManyRows(m: Declared): string[] {
  const rows = new Map<string, Set<string>>()
  for (const e of m.entries.filter(e => !e.unlisted && e.section !== 'setup')) {
    const group = e.group ?? m.id
    rows.set(group, (rows.get(group) ?? new Set<string>()).add(e.area ?? e.id))
  }
  return [...rows].filter(([, ids]) => ids.size > ENTRIES_PER_MODULE)
    .map(([group, ids]) => `${m.root}: lists ${ids.size} entries in the console group "${group}"; at most ${ENTRIES_PER_MODULE}. Declare a core.navigation-area and give related entries \`area\`, so they are tabs of one entry`)
}

function repeatedLabels(all: Declared[]): string[] {
  const users = new Map<string, string[]>()
  const use = (label: string | undefined, id: string) => { if (label) users.set(label, [...(users.get(label) ?? []), id]) }
  for (const m of all) {
    for (const e of m.entries.filter(e => !e.unlisted && !e.area)) use(m.text[e.label ?? entryLabelKey(e.id)], e.id)
    for (const a of m.areas) use(m.text[areaLabelKey(a.id)], a.id)
  }
  return [...users].filter(([, ids]) => ids.length > 1).map(([label, ids]) => `the sidebar label "${label}" is used by ${ids.join(' and ')}; say what each one is`)
}

/** What the sidebar's rules find. Reported, not yet refused, until every module is regrouped. */
export function checkSidebar(modules: Loaded[]): string[] {
  const all = declared(modules)
  return [...all.flatMap(setUpInSidebar), ...all.flatMap(tooManyRows), ...repeatedLabels(all)]
}
