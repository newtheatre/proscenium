// PM-S1 groups the practice cards under the live screen each opens: the live navigation entry whose
// address covers the scenario's first route, named by its catalogue key as the live hub names it.
import { entryLabelKey, resolveEntry } from '../../shared/navigation'

export interface PracticeScreen { to: string, label: string, icon?: string }
interface LiveEntry { id: string, to: string, match?: string, label?: string, icon?: string }

/** The live screen a scenario opens, or null when no live entry covers its first route. */
export function screenFor(live: readonly LiveEntry[], routes: readonly string[]): PracticeScreen | null {
  const entry = routes[0] ? resolveEntry(live, routes[0]) : undefined
  if (!entry) return null
  return { to: entry.to, label: entry.label ?? entryLabelKey(entry.id), ...(entry.icon ? { icon: entry.icon } : {}) }
}
