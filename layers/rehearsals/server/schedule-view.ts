// What someone sees of a production's schedule (part 3, "Who sees what"; rules V1 to V3): managers and
// viewers see everything, the team its published calls, the whole of them or only their own as the schedule says.
import { sql } from 'drizzle-orm'
import { can, inAccountScope, useDb, useSetting, type Actor } from '#kit'
import { getSchedule, type Schedule } from './schedules'
import type { CallState, RoomState } from '../shared/states'

export interface SeenCall {
  id: string
  kindTermId: string
  title: string | null
  startsAt: number
  endsAt: number
  bookableId: string | null
  place: string | null
  roomState: RoomState
  state: CallState
  version: number
  notes: string | null
  privateNotes?: string | null
  units: { unitId: string, label: string, name: string | null, atLocal: string | null }[]
  people: { accountId: string, source: 'unit' | 'added', fromAt: number | null, untilAt: number | null }[]
}
export interface SeenSchedule { schedule: (Pick<Schedule, 'id' | 'firstDate' | 'lastDate' | 'state'> & { teamSees: 'full' | 'own' }) | null, canView: boolean, calls: SeenCall[] }

interface Row { id: string, kind_term_id: string, title: string | null, starts_at: number, ends_at: number, bookable_id: string | null, place: string | null, room_state: RoomState, state: CallState, version: number, notes: string | null, private_notes: string | null }

export async function scheduleFor(actor: Actor, productionId: string): Promise<SeenSchedule> {
  const schedule = await getSchedule(productionId)
  const canView = !!(await can(actor, 'rehearsals.schedule.view', ['core.production', productionId])).allowed
  if (!schedule) return { schedule: null, canView, calls: [] }
  const teamSees = schedule.teamSees ?? await useSetting('rehearsals.schedule.team-sees') as 'full' | 'own'
  const me = actor.accountId ?? ''
  const mine = sql`id IN (SELECT call_id FROM rehearsals_call_people WHERE ${inAccountScope('account_id', me)})`
  const seen = canView ? sql`` : sql`AND state IN ('published', 'cancelled') ${teamSees === 'own' ? sql`AND ${mine}` : sql``}`
  const rows = await useDb().all<Row>(sql`SELECT * FROM rehearsals_calls WHERE schedule_id = ${schedule.id} ${seen} ORDER BY starts_at, id`)
  const ofSchedule = sql`call_id IN (SELECT id FROM rehearsals_calls WHERE schedule_id = ${schedule.id})`
  const units = await useDb().all<{ call_id: string, unit_id: string, label: string, name: string | null, at_local: string | null }>(
    sql`SELECT cu.call_id, cu.unit_id, u.label, u.name, cu.at_local FROM rehearsals_call_units cu JOIN rehearsals_units u ON u.id = cu.unit_id WHERE cu.${ofSchedule} ORDER BY cu.call_id, cu.sort`)
  const everyone = canView || teamSees === 'full'
  const people = await useDb().all<{ call_id: string, account_id: string, source: 'unit' | 'added', from_at: number | null, until_at: number | null }>(
    sql`SELECT call_id, account_id, source, from_at, until_at FROM rehearsals_call_people WHERE ${ofSchedule} ${everyone ? sql`` : sql`AND ${inAccountScope('account_id', me)}`} ORDER BY call_id, account_id`)
  const calls = rows.map((r): SeenCall => ({
    id: r.id, kindTermId: r.kind_term_id, title: r.title, startsAt: r.starts_at, endsAt: r.ends_at, bookableId: r.bookable_id, place: r.place,
    roomState: r.room_state, state: r.state, version: r.version, notes: r.notes, ...(canView ? { privateNotes: r.private_notes } : {}),
    units: units.filter(u => u.call_id === r.id).map(u => ({ unitId: u.unit_id, label: u.label, name: u.name, atLocal: u.at_local })),
    people: people.filter(p => p.call_id === r.id).map(p => ({ accountId: p.account_id, source: p.source, fromAt: p.from_at, untilAt: p.until_at })),
  }))
  return { schedule: { id: schedule.id, firstDate: schedule.firstDate, lastDate: schedule.lastDate, state: schedule.state, teamSees }, canView, calls }
}
