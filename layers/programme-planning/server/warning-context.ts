// The warnings' context for each board space, read once per board or review (W13).
import { turnaroundMs } from '#modules/core'
import type { SpaceContext } from './warnings'
import { acknowledged, placedFacts, spaceRules } from './warning-facts'

export async function contextsFor(planId: string, spaces: readonly { id: string, exclusive: number | boolean }[]): Promise<Map<string, SpaceContext>> {
  const [placed, rules, acks, gap] = [await placedFacts(planId), await spaceRules(spaces.map(s => s.id)), await acknowledged(planId), await turnaroundMs()]
  return new Map(spaces.map(s => [s.id, { ...rules.get(s.id)!, exclusive: !!s.exclusive, turnaroundMs: gap, placed, acknowledged: acks }]))
}
