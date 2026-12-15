// A production's rehearsal schedule (part 2, RH-05): its period and defaults, one per production.
import { sql } from 'drizzle-orm'
import { first, newId, nowMs, refuse, type UnitView } from '#kit'
import type { ScheduleInput } from '../shared/calls'

export interface Schedule {
  id: string
  productionId: string
  firstDate: string
  lastDate: string
  defaultBookableId: string | null
  defaultPlace: string | null
  defaultStart: string | null
  defaultLengthMinutes: number | null
  teamSees: 'full' | 'own' | null
  state: 'active' | 'closed'
}

interface ScheduleRow { id: string, production_id: string, first_date: string, last_date: string, default_bookable_id: string | null, default_place: string | null, default_start: string | null, default_length_minutes: number | null, team_sees: 'full' | 'own' | null, state: 'active' | 'closed' }

const toSchedule = (r: ScheduleRow): Schedule => ({
  id: r.id, productionId: r.production_id, firstDate: r.first_date, lastDate: r.last_date, defaultBookableId: r.default_bookable_id, defaultPlace: r.default_place,
  defaultStart: r.default_start, defaultLengthMinutes: r.default_length_minutes, teamSees: r.team_sees, state: r.state,
})

export async function getSchedule(productionId: string): Promise<Schedule | null> {
  const row = await first<ScheduleRow>('SELECT * FROM rehearsals_schedules WHERE production_id = ?', productionId)
  return row ? toSchedule(row) : null
}

/** C1: calls are made only on an active schedule. */
export async function activeSchedule(productionId: string): Promise<Schedule> {
  const schedule = await getSchedule(productionId)
  if (!schedule) refuse('rehearsals.no-schedule', 'This production has no rehearsal schedule yet.', { status: 409, remedy: 'Set the rehearsal period first.' })
  if (schedule!.state !== 'active') refuse('rehearsals.closed', 'This rehearsal schedule is closed.', { status: 409 })
  return schedule!
}

/** Sets the period and defaults, making the schedule the first time. Returns its id. */
export async function saveSchedule(unit: UnitView, productionId: string, input: ScheduleInput): Promise<string> {
  const existing = await getSchedule(productionId)
  if (existing?.state === 'closed') refuse('rehearsals.closed', 'This rehearsal schedule is closed.', { status: 409 })
  if (!await first('SELECT 1 FROM core_productions WHERE id = ? AND state NOT IN (\'cancelled\', \'withdrawn\')', productionId)) refuse('core.not-found', 'There is no such production.', { status: 404 })
  const id = existing?.id ?? newId('rhsd')
  const at = nowMs()
  unit.add(sql`INSERT INTO rehearsals_schedules (id, production_id, first_date, last_date, default_bookable_id, default_place, default_start, default_length_minutes, team_sees, created_at, updated_at)
    VALUES (${id}, ${productionId}, ${input.firstDate}, ${input.lastDate}, ${input.defaultBookableId}, ${input.defaultPlace}, ${input.defaultStart}, ${input.defaultLengthMinutes}, ${input.teamSees}, ${at}, ${at})
    ON CONFLICT (production_id) DO UPDATE SET first_date = excluded.first_date, last_date = excluded.last_date, default_bookable_id = excluded.default_bookable_id,
      default_place = excluded.default_place, default_start = excluded.default_start, default_length_minutes = excluded.default_length_minutes,
      team_sees = excluded.team_sees, updated_at = excluded.updated_at WHERE rehearsals_schedules.state = 'active'`)
    .expect(1, { code: 'rehearsals.closed', reason: 'This rehearsal schedule is closed.' })
  unit.audit({ action: existing ? 'update' : 'create', record: ['rehearsals.schedule', id] })
  return id
}
