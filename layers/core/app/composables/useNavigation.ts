import type { NavGroup, NavItem, ShellName } from '../../shared/navigation'

export interface ShellNavigation {
  items: NavItem[]
  groups: NavGroup[]
  tools?: { id: string, component: string }[]
  /** The console's only: the person's pinned rows in their order, and how many they may pin (UI-49). */
  pins?: string[]
  pinLimit?: number
}

/** The menu of one shell for the viewer. The console's comes as groups, each split into everyday and set-up. */
export function useNavigation(shell: ShellName) {
  return useAPI<ShellNavigation>('/api/core/navigation', {
    query: { shell },
    key: `core:navigation:${shell}`,
    default: () => ({ items: [], groups: [], tools: [] }),
  })
}
