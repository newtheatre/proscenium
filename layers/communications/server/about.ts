// The Messages tabs (COM-21): whom a new notice may go to from a production's page (each source taking
// the production or one of its performances) or from a performance's page (each taking that performance).
import { all, can, first, refuse } from '#kit'
import type { Actor } from '#kit'
import type { NoticeChoice, NoticesAbout, RecordMessages } from '../shared/views'
import { listNotices } from './campaigns'
import { audienceSources, type AvailableSource } from './sources'

const RECORDS = ['core.production', 'core.performance']

/** The one record a source takes, when it takes nothing else that is needed. */
function recordParameter(source: AvailableSource): { name: string, type: string } | null {
  const needed = Object.entries(source.parameters).filter(([, p]) => !p.optional)
  const [only] = needed
  if (needed.length !== 1 || only![1].kind !== 'record' || !RECORDS.includes(only![1].type)) return null
  return { name: only![0], type: only![1].type }
}

async function recordsFor(about: NoticesAbout): Promise<Record<string, { id: string, startsAt: number | null }[]>> {
  const performances = 'production' in about
    ? await all<{ id: string, starts_at: number }>('SELECT id, starts_at FROM core_performances WHERE production_id = ? AND state <> \'cancelled\' ORDER BY starts_at, id', about.production)
    : await all<{ id: string, starts_at: number }>('SELECT id, starts_at FROM core_performances WHERE id = ?', about.performance)
  return {
    'core.production': 'production' in about ? [{ id: about.production, startsAt: null }] : [],
    'core.performance': performances.map(p => ({ id: p.id, startsAt: p.starts_at })),
  }
}

/** Every way to reach people about this record that this person may use, the production first, then each performance by date. */
export async function noticeChoices(actor: Actor, about: NoticesAbout): Promise<NoticeChoice[]> {
  const records = await recordsFor(about)
  const out: NoticeChoice[] = []
  for (const source of (await audienceSources()).filter(s => s.notices)) {
    const on = recordParameter(source)
    if (!on) continue
    for (const record of records[on.type] ?? []) {
      const target = source.abilityOn ? [on.type, record.id] as const : undefined
      if (!(await can(actor, source.ability as never, target as never)).allowed) continue
      out.push({ sourceKey: source.key, label: source.label, params: { [on.name]: record.id }, startsAt: record.startsAt })
    }
  }
  return out.sort((a, b) => (a.startsAt ?? 0) - (b.startsAt ?? 0))
}

/** A Messages tab: the notices about the record and, for someone who may send, whom a new one may go to. */
export async function recordMessages(actor: Actor, about: NoticesAbout): Promise<RecordMessages> {
  const [table, id, missing] = 'production' in about
    ? ['core_productions', about.production, 'There is no such production.']
    : ['core_performances', about.performance, 'There is no such performance.']
  if (!await first(`SELECT 1 FROM ${table} WHERE id = ?`, id)) refuse('core.not-found', missing, { status: 404 })
  const canSend = (await can(actor, 'communications.notice.send')).allowed
  return { notices: await listNotices(about), canSend, choices: canSend ? await noticeChoices(actor, about) : [] }
}
