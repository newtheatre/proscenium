// PD-42: a position's training requirements, checked at the later of now and the first performance.
// Not met warns and flags; nothing is refused. An unavailable source counts as met, so Training off flags nothing.
import { first, nowMs, requirements, usePoint } from '#kit'
import type { PositionRow, TeamRow, TrainingGap } from '../shared/productions'

async function checkAt(productionId: string): Promise<number> {
  const row = await first<{ at: number | null }>('SELECT first_starts_at AS at FROM core_productions WHERE id = ?', productionId)
  return Math.max(nowMs(), row?.at ?? 0)
}

/** What each pair of person and position lacks, keyed `account:position`; met pairs are left out. */
async function gaps(productionId: string, pairs: { accountId: string, position: PositionRow }[]): Promise<Map<string, TrainingGap[]>> {
  const out = new Map<string, TrainingGap[]>()
  const asked = pairs.filter(p => p.position.requirements.length)
  if (!asked.length) return out
  const refs = [...new Set(asked.flatMap(p => p.position.requirements))]
  const [answers, described] = await Promise.all([
    requirements.check({ accounts: [...new Set(asked.map(p => p.accountId))], refs, at: await checkAt(productionId), record: ['core.production', productionId], whenUnavailable: 'met' }),
    requirements.describe(refs),
  ])
  for (const { accountId, position } of asked) {
    const lacking = answers.filter(a => a.account === accountId && position.requirements.includes(a.ref) && a.verdict === 'not-met' && !a.unavailable && !a.notAllowed)
    if (lacking.length) out.set(`${accountId}:${position.id}`, lacking.map(a => ({ ref: a.ref, label: described[a.ref]?.label ?? a.ref, reason: a.reason ?? a.summary ?? null, remedy: a.remedy ?? null })))
  }
  return out
}

/** The current team's flags for leads, keyed by team member id. */
export async function teamGaps(productionId: string, team: TeamRow[], positions: PositionRow[]): Promise<Record<string, TrainingGap[]>> {
  const byId = new Map(positions.map(p => [p.id, p]))
  const pairs = team.flatMap(m => byId.has(m.positionId) ? [{ accountId: m.accountId, position: byId.get(m.positionId)! }] : [])
  const found = await gaps(productionId, pairs)
  return Object.fromEntries(team.flatMap(m => found.has(`${m.accountId}:${m.positionId}`) ? [[m.teamMemberId, found.get(`${m.accountId}:${m.positionId}`)!]] : []))
}

/** The add and change forms' warning for one person in one position. */
export async function candidateGaps(productionId: string, accountId: string, position: PositionRow): Promise<TrainingGap[]> {
  return (await gaps(productionId, [{ accountId, position }])).get(`${accountId}:${position.id}`) ?? []
}

/** What the positions screen offers: each source's options, and labels for refs already stored. */
export async function requirementChoices(stored: string[]): Promise<{ options: { value: string, label: string }[], labels: Record<string, string> }> {
  const sources = (await usePoint('core.requirement')).map(c => c.id).filter(id => id === 'training')
  const offered = (await Promise.all(sources.map(id => requirements.options(id, '')))).flat()
  const described = await requirements.describe([...new Set(stored)])
  const labels: Record<string, string> = Object.fromEntries(offered.map(o => [o.reference, o.label]))
  for (const [ref, d] of Object.entries(described)) labels[ref] = d.label
  return { options: offered.map(o => ({ value: o.reference, label: o.label })), labels }
}
