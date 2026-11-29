// Shared set-up for the rehearsals tests: the modules on, a production with a schedule, a room in
// Spaces with the purposes the call kinds use, and requests made as a schedule manager.
import { expect } from 'vitest'
import { changeSetting, createUnit, newId, setAccessProvider, setClock, type Actor } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, env, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import schedulePerformance from '../../../core/server/api/core/performances/[id]/schedule.post'
import createVenue from '../../../core/server/api/core/venues/index.post'
import putSchedule from '../../server/api/rehearsals/productions/[id]/schedule.put'
import makeCall from '../../server/api/rehearsals/calls/index.post'
import changeCall from '../../server/api/rehearsals/calls/[id]/index.patch'
import deleteCall from '../../server/api/rehearsals/calls/[id]/index.delete'
import publishCall from '../../server/api/rehearsals/calls/[id]/publish.post'
import cancelCall from '../../server/api/rehearsals/calls/[id]/cancel.post'
import seedPositions from '../../../productions/server/listeners/positions'
import { CALL_KIND_VOCABULARY } from '../../shared/states'

export const app = server({
  'POST /api/core/productions': createProduction,
  'POST /api/core/productions/:id/performances': addPerformance,
  'POST /api/core/performances/:id/schedule': schedulePerformance,
  'POST /api/core/venues': createVenue,
  'PUT /api/rehearsals/productions/:id/schedule': putSchedule,
  'POST /api/rehearsals/calls': makeCall,
  'PATCH /api/rehearsals/calls/:id': changeCall,
  'DELETE /api/rehearsals/calls/:id': deleteCall,
  'POST /api/rehearsals/calls/:id/publish': publishCall,
  'POST /api/rehearsals/calls/:id/cancel': cancelCall,
})

export const NOV_24 = Date.UTC(2026, 10, 24, 9)
export const HOUR = 3_600_000
export const DAY = 24 * HOUR
/** A Tuesday in December 2026, 00:00 in London, inside Spaces' booking horizon from NOV_24. */
export const DEC_8 = Date.UTC(2026, 11, 8)
export const at = (day: number, hour: number, minute = 0) => DEC_8 + day * DAY + hour * HOUR + minute * 60_000

export const admin = person(['core.production.create', 'core.performance.schedule', 'core.venue.manage'])
export const manager = () => person(['rehearsals.schedule.manage', 'spaces.booking.request'])

export async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
export const code = (r: { body: any }) => r.body?.code ?? r.body?.data?.code
export const ok = <T = any>(r: { status: number, body: T }): T => {
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body
}

let n = 0
/** The modules on, London time, and the Spaces purposes the starting call kinds name. */
export async function ready(): Promise<void> {
  setClock(NOV_24)
  resetRateLimits()
  for (const id of ['spaces', 'productions', 'availability', 'rehearsals']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await unit.commit()
  })
  const stamp = Date.now()
  for (const [slug, tier] of [['rehearsal', 3], ['technical', 2]] as const) {
    await rows('INSERT OR IGNORE INTO spaces_purposes (id, slug, name, tier, open_to, needs_production, approval, can_be_bumped, created_at, updated_at) VALUES (?, ?, ?, ?, \'bookers\', 1, \'automatic\', 1, ?, ?)',
      newId('bpu'), slug, `Purpose ${slug}`, tier, stamp, stamp)
  }
}

/** A production with a rehearsal schedule across December. */
export async function production(): Promise<{ productionId: string }> {
  const made = ok(await req(admin, 'POST', '/api/core/productions', { title: `Rehearsing ${++n}`, kind: 'own' }))
  ok(await req(manager(), 'PUT', `/api/rehearsals/productions/${made.id}/schedule`, { firstDate: '2026-12-01', lastDate: '2026-12-31' }))
  return { productionId: made.id as string }
}

/** A room open at all hours, in a venue of its own. */
export async function room(): Promise<{ bookableId: string, venueId: string, spaceId: string }> {
  const venue = ok(await req(admin, 'POST', '/api/core/venues', { name: `Rehearsal venue ${++n}` }))
  const bookableId = newId('bkb')
  const stamp = Date.now()
  await rows('INSERT INTO spaces_bookables (id, kind, space_id, control, always_open, created_at, updated_at) VALUES (?, \'space\', ?, \'own\', 1, ?, ?)', bookableId, venue.spaceId, stamp, stamp)
  return { bookableId, venueId: venue.venueId, spaceId: venue.spaceId }
}

/** The id of a call kind by slug, made with the vocabulary the first time it is asked for. */
export async function kind(slug = 'rehearsal'): Promise<string> {
  const { ensureVocabularies } = await import('../../../core/server/vocabularies/service')
  await inContext(() => ensureVocabularies('rehearsals'))
  const [term] = await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key = ? AND slug = ?', CALL_KIND_VOCABULARY, slug)
  return term!.id
}

/** A schedule manager the theatre has granted in the database, so holdersOf finds them; the access provider answers for them too. */
export async function grantedManager(): Promise<string> {
  const lead = newId('acc')
  const at = DEC_8 - 30 * DAY
  const roleId = newId('rol')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Stage Manager\', \'self\', ?, ?)').bind(lead, at, at).run()
  await env.DB.prepare('INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, \'SMs\', 0, 1, 0, \'none\', ?)').bind(roleId, `sms-${roleId.slice(-8)}`, at).run()
  await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, \'rehearsals.schedule.manage\')').bind(roleId).run()
  await env.DB.prepare('INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, \'site\', ?, \'acc_testgranter\', ?)').bind(newId('gra'), lead, roleId, at, at).run()
  setAccessProvider({ ...testAccess, grants: async actor => (actor.accountId === lead ? [{ ability: 'rehearsals.schedule.manage', via: 'role' }] : actor.grants ?? []) as never })
  return lead
}

/** The production team's positions, which a team member needs one of. */
export async function positions(): Promise<void> {
  await inContext(async () => {
    const unit = createUnit()
    await seedPositions({ payload: { moduleId: 'productions' } } as never, unit.view())
    await unit.commit()
  })
}

/** An account on the production's team. */
export async function castMember(productionId: string, name: string): Promise<string> {
  const accountId = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(accountId, name, Date.now()).run()
  const [position] = await rows<{ id: string }>('SELECT id FROM productions_positions WHERE archived_at IS NULL ORDER BY sort LIMIT 1')
  await env.DB.prepare('INSERT INTO productions_team_members (id, production_id, account_id, position_id, joined_on, created_at) VALUES (?, ?, ?, ?, \'2026-11-01\', ?)')
    .bind(newId('ptm'), productionId, accountId, position!.id, Date.now()).run()
  return accountId
}

export const callRow = (id: string) => rows<{ state: string, room_state: string, room_lost_reason: string | null, starts_at: number, version: number }>(
  'SELECT state, room_state, room_lost_reason, starts_at, version FROM rehearsals_calls WHERE id = ?', id).then(r => r[0])
export const roomBookings = (callId: string) => rows<{ state: string, starts_at: number, closed_reason: string | null }>(
  'SELECT state, starts_at, closed_reason FROM spaces_bookings WHERE origin_type = \'rehearsals.call\' AND origin_id = ? ORDER BY created_at, id', callId)
export { env }
