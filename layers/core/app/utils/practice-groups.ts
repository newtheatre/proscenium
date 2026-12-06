// PM-S1: the practice cards grouped under the live screen each opens, in the order the list gives
// them; a scenario no live entry covers goes in a last group with no screen.
export interface PracticeGroupScreen { to: string, label: string, icon?: string }
export interface PracticeGroup<T> { key: string, screen: PracticeGroupScreen | null, scenarios: T[] }

export function practiceGroups<T extends { screen?: PracticeGroupScreen | null }>(scenarios: readonly T[]): PracticeGroup<T>[] {
  const groups = new Map<string, PracticeGroup<T>>()
  for (const s of scenarios) {
    const key = s.screen?.to ?? ''
    const group = groups.get(key) ?? { key, screen: s.screen ?? null, scenarios: [] }
    group.scenarios.push(s)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => Number(!a.screen) - Number(!b.screen))
}
