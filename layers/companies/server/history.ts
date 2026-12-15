// One row of an engagement's history (spec part 3): every change writes one in its own batch.
import { newId, nowMs } from '#kit'
import type { Actor, UnitView } from '#kit'

export interface HistoryRow { engagementId: string, kind: string, from?: string | null, to?: string | null, detail?: Record<string, unknown>, at?: number }

export function history(unit: Pick<UnitView, 'add'>, actor: Actor | null, row: HistoryRow): void {
  const at = row.at ?? nowMs()
  unit.add({
    sql: 'INSERT INTO companies_engagement_events (id, engagement_id, kind, from_state, to_state, detail, actor_id, at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    params: [newId('cpev'), row.engagementId, row.kind, row.from ?? null, row.to ?? null, row.detail ? JSON.stringify(row.detail) : null, actor?.accountId ?? null, at, at],
  })
}
