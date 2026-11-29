// Shared set-up for the festival tests: the module on, its routes mounted, and helpers that make a
// season, a festival with days, and a space.
import { beforeAll, expect } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import type { Actor, defineTask } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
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

export async function space(name = 'Festival venue'): Promise<{ venueId: string, spaceId: string }> {
  const res = await req(person(['core.venue.manage']), 'POST', '/api/core/venues', { name })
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
