// The election log (part 2): an append-only record of what happened when, numbers and ids only (0011).
import { newId, nowMs } from '#kit'
import type { UnitView } from '#kit'
import type { LogAction } from '../shared/elections'

export type ActorRole = 'returning-officer' | 'deputy' | 'scrutineer' | 'teller' | 'system'
export type Figures = Record<string, number | string | null>

export function logEntry(unit: UnitView, electionId: string, action: LogAction, options: { figures?: Figures, role?: ActorRole | null } = {}): void {
  unit.add({
    sql: 'INSERT INTO elections_log (id, election_id, action, figures, actor_role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    params: [newId('ell'), electionId, action, JSON.stringify(options.figures ?? {}), options.role ?? null, nowMs()],
  })
}

export interface LogRow { id: string, action: LogAction, figures: Figures, actorRole: ActorRole | null, at: number }
