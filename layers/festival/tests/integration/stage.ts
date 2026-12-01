// Shared set-up for the festival tests: the module on, its routes mounted, and helpers that make a
// season, a festival with days, and a space.
import { beforeAll, expect } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import type { Actor, defineTask } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import listGet from '../../server/api/festival/festivals/index.get'
import createPost from '../../server/api/festival/festivals/index.post'
import oneGet from '../../server/api/festival/festivals/[id]/index.get'
import onePatch from '../../server/api/festival/festivals/[id]/index.patch'
import oneDelete from '../../server/api/festival/festivals/[id]/index.delete'
import daysPut from '../../server/api/festival/festivals/[id]/days.put'
import columnsPut from '../../server/api/festival/festivals/[id]/columns.put'
import announcePost from '../../server/api/festival/festivals/[id]/announce.post'
import withdrawPost from '../../server/api/festival/festivals/[id]/withdraw.post'
import archivePost from '../../server/api/festival/festivals/[id]/archive.post'
import restorePost from '../../server/api/festival/festivals/[id]/restore.post'
import publicHome from '../../server/api/festival/public/[slug]/index.get'
import publicDay from '../../server/api/festival/public/[slug]/day/[date].get'
import publicNow from '../../server/api/festival/public/[slug]/now.get'
import publicEvents from '../../server/api/festival/public/[slug]/events.get'
import planGet from '../../server/api/festival/plan/[id].get'
import planPut from '../../server/api/festival/plan/[id].put'
import planDelete from '../../server/api/festival/plan/[id].delete'
import keepDevicePost from '../../server/api/festival/plan/[id]/keep-device.post'
import plansMineGet from '../../server/api/festival/mine/plans.get'
import seasonState from '../../../core/server/api/core/seasons/[id]/state.post'
import createVenue from '../../../core/server/api/core/venues/index.post'

export const app = server({
  'GET /api/festival/festivals': listGet,
  'POST /api/festival/festivals': createPost,
  'GET /api/festival/festivals/:id': oneGet,
  'PATCH /api/festival/festivals/:id': onePatch,
  'DELETE /api/festival/festivals/:id': oneDelete,
  'PUT /api/festival/festivals/:id/days': daysPut,
  'PUT /api/festival/festivals/:id/columns': columnsPut,
  'POST /api/festival/festivals/:id/announce': announcePost,
  'POST /api/festival/festivals/:id/withdraw': withdrawPost,
  'POST /api/festival/festivals/:id/archive': archivePost,
  'POST /api/festival/festivals/:id/restore': restorePost,
  'GET /api/festival/public/:slug': publicHome,
  'GET /api/festival/public/:slug/day/:date': publicDay,
  'GET /api/festival/public/:slug/now': publicNow,
  'GET /api/festival/public/:slug/events': publicEvents,
  'GET /api/festival/plan/:id': planGet,
  'PUT /api/festival/plan/:id': planPut,
  'DELETE /api/festival/plan/:id': planDelete,
  'POST /api/festival/plan/:id/keep-device': keepDevicePost,
  'GET /api/festival/mine/plans': plansMineGet,
  'POST /api/core/seasons/:id/state': seasonState,
  'POST /api/core/venues': createVenue,
})

/** 29 November 2026, midday in London. */
export const NOV_29 = Date.UTC(2026, 10, 29, 12)
export const director = person(['festival.festival.manage'])
export const previewer = person(['festival.timetable.preview'])
export const stranger = person([])
export const seasons = person(['core.season.manage'])

export async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

export async function setting(key: string, value: unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true })
    await unit.commit()
  })
}

let n = 0
export async function season(fields: { startsOn?: string, endsOn?: string, state?: string } = {}): Promise<{ id: string, slug: string, name: string }> {
  n++
  const id = newId('sea')
  const slug = `festival-season-${id.slice(-8)}`
  const name = `Festival season ${n}`
  await rows('INSERT INTO core_seasons (id, slug, name, starts_on, ends_on, state, created_at) VALUES (?, ?, ?, ?, ?, ?, 0)', id, slug, name, fields.startsOn ?? '2027-06-10', fields.endsOn ?? '2027-06-20', fields.state ?? 'published')
  return { id, slug, name }
}

export async function made(seasonId: string): Promise<string> {
  const res = await req(director, 'POST', '/api/festival/festivals', { seasonId })
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  return res.body.festivalId
}

export const day = (operatingDay: string, extra: Record<string, unknown> = {}) => ({ operatingDay, label: null, gridFrom: null, gridUntil: null, note: null, ...extra })

/** A festival on a new season with the days given, ready to announce when the season is published. */
export async function withDays(days: string[], fields: { startsOn?: string, endsOn?: string, state?: string } = {}): Promise<{ id: string, seasonId: string }> {
  const s = await season(fields)
  const id = await made(s.id)
  const res = await req(director, 'PUT', `/api/festival/festivals/${id}/days`, { days: days.map(d => day(d)) })
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  return { id, seasonId: s.id }
}

let venues = 0
export async function space(name = 'Festival venue'): Promise<{ venueId: string, spaceId: string }> {
  venues++
  const res = await req(person(['core.venue.manage']), 'POST', '/api/core/venues', { name: `${name} ${venues}` })
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  return res.body
}

/** Runs a task as the scheduler does: in a job's context, with its own unit, committed. */
export async function runTask(task: Parameters<typeof defineTask>[0]): Promise<void> {
  await inContext(async () => {
    const unit = createUnit()
    await task(unit.view(), { dueAt: Date.now() })
    await unit.commit()
  }, { kind: 'job' })
}

export async function state(id: string): Promise<string> {
  return (await rows<{ state: string }>('SELECT state FROM festival_festivals WHERE id = ?', id))[0]!.state
}

beforeAll(async () => {
  setClock(NOV_29)
  resetRateLimits()
  await setModule('festival', true)
  await setting('core.locale.time-zone', 'Europe/London')
})

export async function production(seasonId: string, fields: { title?: string, state?: string, listed?: boolean } = {}): Promise<{ id: string, slug: string }> {
  const id = newId('prd')
  await env.DB.prepare('INSERT INTO core_productions (id, slug, title, kind, season_id, running_minutes, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, ?, ?, \'visiting\', ?, 60, ?, ?, 1, 0, 0, 0)')
    .bind(id, id, fields.title ?? 'Festival act', seasonId, fields.state ?? 'published', fields.listed === false ? 0 : 1).run()
  return { id, slug: id }
}

export async function showing(productionId: string, place: { venueId: string, spaceId: string }, f: { startsAt: number, endsAt: number, day: string, state?: string, shape?: string, doorsAt?: number }): Promise<string> {
  const id = newId('perf')
  const cancelled = f.state === 'cancelled'
  await env.DB.prepare('INSERT INTO core_performances (id, production_id, venue_id, space_id, starts_at, doors_at, ends_at, operating_day, state, shape, cancelled_at, cancel_reason_term_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? THEN (SELECT id FROM core_terms LIMIT 1) END, 0)')
    .bind(id, productionId, place.venueId, place.spaceId, f.startsAt, f.doorsAt ?? null, f.endsAt, f.day, f.state ?? 'scheduled', f.shape ?? 'timed', cancelled ? 1 : null, cancelled ? 1 : 0).run()
  return id
}
