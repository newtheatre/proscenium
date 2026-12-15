// Turn into… (S10, AV-17, T-AV-22): only targets the organiser may use are offered, a found time or a
// decided poll is handed to the target with its people and groups, and the poll keeps what it became.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type Actor, type UnitView } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { crews } from '../../../../tests/fixtures/modules/crews/server/contributions/availability.group/crews'
import { jobs } from '../../../../tests/fixtures/modules/crews/server/contributions/availability.target/job'
import offered from '../../server/api/availability/targets/index.get'
import openPost from '../../server/api/availability/targets/[id]/open.post'
import pollPost from '../../server/api/availability/polls/index.post'
import pollView from '../../server/api/availability/polls/[id]/index.get'
import decidePost from '../../server/api/availability/polls/[id]/decide.post'

const app = server({
  'GET /api/availability/targets': offered,
  'POST /api/availability/targets/:id/open': openPost,
  'POST /api/availability/polls': pollPost,
  'GET /api/availability/polls/:id': pollView,
  'POST /api/availability/polls/:id/decide': decidePost,
})

const NOV_24 = Date.UTC(2026, 10, 24, 9)
const TUESDAY = '2027-01-12'
const at = (h: number) => Date.UTC(2027, 0, 12, h)

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function account(name: string): Promise<Actor> {
  const who = person(['availability.find.use'])
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', who.accountId, name, NOV_24, NOV_24)
  return who
}
async function run(write: (unit: UnitView) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const slot = (fields: Record<string, unknown> = {}) => ({ date: TUESDAY, start: 1080, end: 1200, title: 'Fight call', groupIds: ['crews:jobs'], accountIds: [], ...fields })

let ana: Actor, ben: Actor, organiser: Actor, outsider: Actor

beforeAll(async () => {
  setClock(NOV_24)
  resetRateLimits()
  await setModule('availability', true)
  await setModule('crews', true)
  await run(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  ;[ana, ben, organiser, outsider] = [await account('Ana'), await account('Ben'), await account('Ola'), await account('Out')]
  crews.set('crews:jobs', { label: 'Job crew', members: [ana.accountId!, ben.accountId!], planners: [organiser.accountId!] })
})

describe('turning a found time into something (S10, T-AV-22)', () => {
  it('offers only what the organiser may make, and hands over the slot with its people and groups', async () => {
    expect((await req(organiser, 'GET', '/api/availability/targets?groupIds=crews:jobs')).body.targets).toEqual([{ id: 'crews.job', label: 'Crew job' }])
    expect((await req(outsider, 'GET', '/api/availability/targets?groupIds=crews:jobs')).body.targets).toEqual([])

    const made = await req(organiser, 'POST', '/api/availability/targets/crews.job/open', slot())
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(made.body).toEqual({ link: '/crews/jobs/job1' })
    expect(jobs.at(-1)).toEqual({ from: at(18), to: at(20), accountIds: expect.arrayContaining([ana.accountId, ben.accountId]), groupIds: ['crews:jobs'], title: 'Fight call' })
    expect((await req(outsider, 'POST', '/api/availability/targets/crews.job/open', slot())).status).toBe(403)
    expect((await req(organiser, 'POST', '/api/availability/targets/nothing.here/open', slot())).status).toBe(404)
  })

  it('turns a decided poll into it, and the poll keeps what it became', async () => {
    const { body: { pollId } } = await req(organiser, 'POST', '/api/availability/polls', { title: 'Get-in', groupIds: ['crews:jobs'], accountIds: [], must: [], spaceIds: [], length: 60, slots: [{ date: TUESDAY, start: 1080 }, { date: TUESDAY, start: 1200 }], answersBy: '2026-12-01' })
    expect((await req(organiser, 'POST', '/api/availability/targets/crews.job/open', { findId: pollId })).body.code).toBe('availability.poll.undecided')
    const { body: { slots } } = await req(organiser, 'GET', `/api/availability/polls/${pollId}`)
    await req(organiser, 'POST', `/api/availability/polls/${pollId}/decide`, { slotId: slots[1].id })
    expect((await req(ana, 'POST', '/api/availability/targets/crews.job/open', { findId: pollId })).status).toBe(403)

    const made = await req(organiser, 'POST', '/api/availability/targets/crews.job/open', { findId: pollId })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(jobs.at(-1)).toMatchObject({ from: at(20), to: at(21), groupIds: ['crews:jobs'], title: 'Get-in' })
    expect(await rows('SELECT target_id, outcome_ref FROM availability_finds WHERE id = ?', pollId)).toEqual([{ target_id: 'crews.job', outcome_ref: made.body.link.replace('/crews/jobs/', 'crews.job:') }])
    expect((await req(organiser, 'POST', '/api/availability/targets/crews.job/open', { findId: pollId })).body.code).toBe('availability.poll.turned')
    expect(await rows('SELECT outcome_ref FROM availability_finds WHERE id = ?', pollId)).toEqual([{ outcome_ref: made.body.link.replace('/crews/jobs/', 'crews.job:') }])
  })
})
