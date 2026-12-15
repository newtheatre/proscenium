import type { ContextMenuItem, DropdownMenuItem } from '@nuxt/ui'
import type { InjectionKey } from 'vue'

type Items = DropdownMenuItem[] | DropdownMenuItem[][]

/**
 * How a row's RowActions tells the row what its menu holds, so the right-click menu is the same one.
 * `shape` is reactive and changes only when the menu's words do; `items` is read without tracking.
 */
export interface RowMenuSource { shape: () => string, items: () => Items }
export const ROW_MENU: InjectionKey<(source: RowMenuSource) => () => void> = Symbol('core:row-menu')

/** An item that cannot be chosen now says why: `reason` is drawn under its label and the item is disabled. */
export type ReasonedItem = DropdownMenuItem & { reason?: string }
const reasoned = (item: ReasonedItem): DropdownMenuItem => item.reason ? { ...item, disabled: true, description: item.reason } : item

/** A menu with each item's `reason` drawn, in the same groups. */
export function withReasons(items: Items): Items {
  return (Array.isArray(items[0]) ? (items as DropdownMenuItem[][]).map(group => group.map(reasoned)) : (items as DropdownMenuItem[]).map(reasoned)) as Items
}

/** A menu's words and states without its handlers: equal for two renders of the same menu. */
export const menuShape = (items: Items): string => JSON.stringify(items, (_key, value: unknown) => typeof value === 'function' ? undefined : value)

/**
 * A row's right-click menu: what its ellipsis menu offers, then "Open in a new tab" where the row
 * is a link. A row with no actions has none, and the browser's own menu shows.
 */
export function rowMenu(items: Items | undefined, to: string | undefined, openLabel: string): ContextMenuItem[][] {
  const list = items ?? []
  const groups = (Array.isArray(list[0]) ? list as DropdownMenuItem[][] : [list as DropdownMenuItem[]]).filter(group => group.length)
  if (!groups.length) return []
  const opening = to ? [[{ label: openLabel, icon: 'i-lucide-external-link', to, target: '_blank' }]] : []
  return [...groups, ...opening] as ContextMenuItem[][]
}

/** What a row ends with, split into what may wrap under its name and its own menu, which stays on the first line. */
export function rowEnding<T extends { type: unknown }>(nodes: readonly T[], menu: unknown): { rest: T[], menu: T[] } {
  return { rest: nodes.filter(n => n.type !== menu), menu: nodes.filter(n => n.type === menu) }
}
