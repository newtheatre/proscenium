import type { NavigationMenuItem } from '@nuxt/ui'
import { resolveEntry } from '../../shared/navigation'

interface Entry { id: string, label: string, to: string, icon: string, match?: string, count?: number, unlisted?: boolean, order?: number, area?: string }
interface Area { id: string, label: string, icon: string, order: number }
interface Group { id: string, label: string, icon: string, everyday: Entry[], setup: Entry[], areas?: Area[] }

/**
 * A sidebar's menu: each group of two or more entries is one collapsible section, open when it holds
 * the current page; a group of one is a plain link; no "Everyday" and "Set up" headings (the
 * entries keep their order, everyday first). The entries of an area are one row, named for the
 * area and leading to its first tab (UI-42). `onSelect` closes the drawer on a phone.
 */
export function sidebarGroups(groups: Group[], options: { t: (key: string) => string, path: string, onSelect: () => void }): NavigationMenuItem[] {
  // An unlisted entry (Merges) is not drawn: its page shows the listed entry it sits below as current.
  const listed = (g: Group) => [...g.everyday, ...g.setup].filter(e => !e.unlisted)
  // One entry is current: the one whose address covers the page most closely, so Who holds what is not Accounts too.
  // A page below an unlisted entry of an area (a record) still marks the area.
  const here = resolveEntry(groups.flatMap(g => [...g.everyday, ...g.setup]), options.path)
  const current = resolveEntry(groups.flatMap(listed), options.path)?.id
  const link = (e: Entry, icon = e.icon): NavigationMenuItem => ({ label: options.t(e.label), icon, to: e.to, active: e.id === current, badge: e.count || undefined, onSelect: options.onSelect })
  const areaLink = (area: Area, tabs: Entry[], icon = area.icon): NavigationMenuItem => ({
    label: options.t(area.label),
    icon,
    to: tabs[0]!.to,
    active: here?.area === area.id,
    badge: tabs.reduce((n, e) => n + (e.count ?? 0), 0) || undefined,
    onSelect: options.onSelect,
  })
  // A group's rows: its entries, with each area's tabs folded into one row at the area's place.
  const rows = (g: Group): { order: number, draw: (icon?: string) => NavigationMenuItem, active: boolean, count: number }[] => {
    const entries = listed(g)
    const areas = (g.areas ?? []).map(area => ({ area, tabs: entries.filter(e => e.area === area.id) })).filter(a => a.tabs.length)
    const folded = new Set(areas.flatMap(a => a.tabs.map(e => e.id)))
    const plain = (section: Entry[]) => section.filter(e => !e.unlisted && !folded.has(e.id)).map((e, i) => ({ order: e.order ?? i, draw: (icon?: string) => link(e, icon ?? e.icon), active: e.id === current, count: e.count ?? 0 }))
    const everyday = [
      ...plain(g.everyday),
      ...areas.map(({ area, tabs }) => ({ order: area.order, draw: (icon?: string) => areaLink(area, tabs, icon), active: here?.area === area.id, count: tabs.reduce((n, e) => n + (e.count ?? 0), 0) })),
    ]
    // Without areas the entries keep the order they came in; with them, the area takes its place by order.
    if (areas.length) everyday.sort((a, b) => a.order - b.order)
    return [...everyday, ...plain(g.setup)]
  }
  return groups.flatMap((g): NavigationMenuItem[] => {
    const drawn = rows(g)
    if (!drawn.length) return []
    if (drawn.length === 1) return [drawn[0]!.draw(g.icon)]
    return [{
      label: options.t(g.label),
      icon: g.icon,
      type: 'trigger',
      defaultOpen: drawn.some(r => r.active),
      badge: drawn.reduce((n, r) => n + r.count, 0) || undefined,
      children: drawn.map(r => r.draw()),
    }]
  })
}
