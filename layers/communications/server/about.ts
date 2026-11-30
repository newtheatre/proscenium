// The Messages tab (COM-21): the notices about a production and its performances, and whom a new one
// may go to from there: each notice source that takes the production, or one of its performances.
import { all, can } from '#kit'
import type { Actor } from '#kit'
import type { NoticeChoice } from '../shared/views'
import { audienceSources, type AvailableSource } from './sources'

const RECORDS = ['core.production', 'core.performance']

/** The one record a source takes, when it takes nothing else that is needed. */
function recordParameter(source: AvailableSource): { name: string, type: string } | null {
  const needed = Object.entries(source.parameters).filter(([, p]) => !p.optional)
  const [only] = needed
  if (needed.length !== 1 || only![1].kind !== 'record' || !RECORDS.includes(only![1].type)) return null
  return { name: only![0], type: only![1].type }
}

/** Every way to reach people about this production that this person may use, the production first, then each performance by date. */
export async function noticeChoices(actor: Actor, productionId: string): Promise<NoticeChoice[]> {
  const performances = await all<{ id: string, starts_at: number }>('SELECT id, starts_at FROM core_performances WHERE production_id = ? AND state <> \'cancelled\' ORDER BY starts_at, id', productionId)
  const out: NoticeChoice[] = []
  for (const source of (await audienceSources()).filter(s => s.notices)) {
    const on = recordParameter(source)
    if (!on) continue
    const records = on.type === 'core.production' ? [{ id: productionId, startsAt: null }] : performances.map(p => ({ id: p.id, startsAt: p.starts_at }))
    for (const record of records) {
      const target = source.abilityOn ? [on.type, record.id] as const : undefined
      if (!(await can(actor, source.ability as never, target as never)).allowed) continue
      out.push({ sourceKey: source.key, label: source.label, params: { [on.name]: record.id }, startsAt: record.startsAt })
    }
  }
  return out.sort((a, b) => (a.startsAt ?? 0) - (b.startsAt ?? 0))
}
