import type { NavigationMenuItem } from '@nuxt/ui'
import { resolveEntry } from '../../shared/navigation'
import { pinnedRows, sidebarRows, type SidebarRow } from '../../shared/navigation-pins'
import { bySection, type ConsoleSection } from '../../shared/navigation-sections'

interface Entry { id: string, label: string, to: string, icon: string, match?: string, count?: number, unlisted?: boolean, order?: number, area?: string }
interface Area { id: string, label: string, icon: string, order: number }
interface Group { id: string, label: string, icon: string, everyday: Entry[], setup: Entry[], areas?: Area[], section?: ConsoleSection }
interface Options { t: (key: string) => string, path: string, onSelect: () => void }
type Row = SidebarRow<Entry, Area>

/** How one row is drawn, the same in its group and in the pinned block. `onSelect` closes the drawer on a phone. */
function rowDrawing(groups: Group[], options: Options) {
  // One entry is current: the one whose address covers the page most closely, so Who holds what is not Accounts too.
  // A page below an unlisted entry of an area (a record) still marks the area.
  const here = resolveEntry(groups.flatMap(g => [...g.everyday, ...g.setup]), options.path)
  const current = resolveEntry(groups.flatMap(g => [...g.everyday, ...g.setup].filter(e => !e.unlisted)), options.path)?.id
  const active = (row: Row) => row.area ? here?.area === row.area.id : row.id === current
  const count = (row: Row) => row.tabs.reduce((n, e) => n + (e.count ?? 0), 0)
  const draw = (row: Row, icon?: string): NavigationMenuItem => ({
    label: options.t(row.area?.label ?? row.tabs[0]!.label),
    icon: icon ?? row.area?.icon ?? row.tabs[0]!.icon,
    to: row.tabs[0]!.to,
    active: active(row),
    badge: count(row) || undefined,
    onSelect: options.onSelect,
  })
  return { active, count, draw }
}

/**
 * A sidebar's menu: each group of two or more rows is one collapsible section, open when it holds
 * the current page; a group of one is a plain link; no "Everyday" and "Set up" headings (the
 * entries keep their order, everyday first). The entries of an area are one row, named for the
 * area and leading to its first tab (UI-42).
 */
export function sidebarGroups(groups: Group[], options: Options): NavigationMenuItem[] {
  const drawGroup = groupDrawing(groups, options)
  return groups.flatMap(drawGroup)
}

function groupDrawing(groups: Group[], options: Options) {
  const { active, count, draw } = rowDrawing(groups, options)
  return (g: Group): NavigationMenuItem[] => {
    const rows = sidebarRows(g)
    if (!rows.length) return []
    if (rows.length === 1) return [draw(rows[0]!, g.icon)]
    return [{
      label: options.t(g.label),
      icon: g.icon,
      type: 'trigger',
      defaultOpen: rows.some(active),
      badge: rows.reduce((n, r) => n + count(r), 0) || undefined,
      children: rows.map(r => draw(r)),
    }]
  }
}

/**
 * The console's menu (UI-50): one list per section, each headed by the section's name, when the
 * viewer's groups fall in two or more sections; otherwise one list with no heading.
 */
export function consoleSidebar(groups: Group[], options: Options): NavigationMenuItem[] | NavigationMenuItem[][] {
  const drawGroup = groupDrawing(groups, options)
  const drawn = groups.map(g => ({ id: g.id, section: g.section, items: drawGroup(g) })).filter(g => g.items.length)
  const sections = bySection(drawn)
  if (sections.length < 2) return drawn.flatMap(g => g.items)
  return sections.map(s => [{ type: 'label' as const, label: options.t(`core.console.sections.${s.section}`) }, ...s.groups.flatMap(g => g.items)])
}

/** The menu as the sidebar collapsed to icons draws it: the sections' lists, without their headings. */
export function withoutHeadings(items: NavigationMenuItem[] | NavigationMenuItem[][]): NavigationMenuItem[] | NavigationMenuItem[][] {
  return items.map(i => Array.isArray(i) ? i.filter(x => x.type !== 'label') : i) as NavigationMenuItem[] | NavigationMenuItem[][]
}

/** The pinned block (UI-49): each pinned row as its group draws it, in the person's order. */
export function pinnedItems(groups: Group[], pins: readonly string[], options: Options): NavigationMenuItem[] {
  const { draw } = rowDrawing(groups, options)
  return pinnedRows(groups, pins).map(r => draw(r))
}
