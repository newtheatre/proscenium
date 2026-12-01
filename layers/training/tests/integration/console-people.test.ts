// The console's people screens (K5 to K7): who holds what with its standing and dates, filtered,
// searched and exported; the matrix of people against competencies; and one person's training.
import { beforeEach, describe, expect, it } from 'vitest'
import { advanceClock, nowMs, type Actor } from '#kit'
import { ANONYMOUS_ACCOUNT } from '#kit/db'
import { env, rows } from '../../../../tests/integration/helpers'
import { DAY, MANAGER, liveCourse, ready, req, someone, text } from './stage'

beforeEach(ready)

const VIEWER = ['training.course.view', 'training.record.view']
const day = (offset: number) => new Date(nowMs() + offset * DAY).toISOString().slice(0, 10)

async function award(manager: Actor, courseId: string, name: string, expiresIn = 300): Promise<{ person: Actor, recordId: string }> {
  const person = await someone(['training.course.view'], name)
  const given = await req(manager, 'POST', `/api/training/courses/${courseId}/awards`, { accountId: person.accountId, reason: 'Trained before the system', expiresOn: day(expiresIn) })
  expect(given.status, JSON.stringify(given.body)).toBe(200)
  return { person, recordId: given.body.recordId }
}

async function competency(manager: Actor, title: string, courseId: string): Promise<string> {
  const made = await req(manager, 'POST', '/api/training/competencies', { title })
  expect((await req(manager, 'PUT', `/api/training/competencies/${made.body.competencyId}/routes`, { routes: [{ label: 'Course', items: [{ kind: 'course', courseId }] }] })).status).toBe(200)
  expect((await req(manager, 'POST', `/api/training/competencies/${made.body.competencyId}/activate`, {})).status).toBe(200)
  return made.body.competencyId
}

const names = (body: { rows: { name: string }[] }) => body.rows.map(r => r.name).sort()

describe('the people list (K5)', () => {
  it('shows each person\'s latest record on a course with its standing, and keeps revoked ones to their view', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager)
    await award(manager, courseId, 'Ada Current')
    await award(manager, courseId, 'Ben Soon', 10)
    const gone = await award(manager, courseId, 'Cat Revoked')
    expect((await req(manager, 'POST', `/api/training/records/${gone.recordId}/revoke`, { code: 'left', note: 'Left the theatre' })).status).toBe(200)

    const held = await req(await someone(VIEWER), 'GET', `/api/training/console/records?course=${courseId}`)
    expect(held.status, JSON.stringify(held.body)).toBe(200)
    expect(held.body.rows.map((r: any) => [r.name, r.standing])).toEqual([['Ben Soon', 'expiring'], ['Ada Current', 'current']])
    expect(names((await req(manager, 'GET', `/api/training/console/records?course=${courseId}&view=revoked`)).body)).toEqual(['Cat Revoked'])
    expect(names((await req(manager, 'GET', `/api/training/console/records?course=${courseId}&view=lapsing`)).body)).toEqual(['Ben Soon'])
  })

  it('finds a person by name through Identity, filters by competency, and is refused to anyone who may not see training', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager)
    const other = await liveCourse(manager)
    await award(manager, courseId, 'Priya Findable')
    await award(manager, other.courseId, 'Priya Elsewhere')
    const id = await competency(manager, 'Fly floor', courseId)

    expect(names((await req(manager, 'GET', `/api/training/console/records?course=${courseId}&q=findable`)).body)).toEqual(['Priya Findable'])
    expect(names((await req(manager, 'GET', `/api/training/console/records?competency=${id}&q=priya`)).body)).toEqual(['Priya Findable'])
    // Filtered by a competency, each row says which way it is held through (R11).
    expect((await req(manager, 'GET', `/api/training/console/records?competency=${id}&q=priya`)).body.rows.map((r: any) => r.heldThrough)).toEqual(['Course'])
    expect((await req(manager, 'GET', `/api/training/console/records?course=${courseId}&q=findable`)).body.rows.map((r: any) => r.heldThrough)).toEqual([null])
    expect((await req(await someone(['training.course.view']), 'GET', '/api/training/console/records')).status).toBe(403)
  })

  it('exports what is filtered as a file, only for those who may export', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager)
    await award(manager, courseId, 'Dan Exported')
    expect((await req(manager, 'GET', `/api/training/console/records/export?course=${courseId}`)).status).toBe(403)

    const exporter = await someone([...VIEWER, 'training.record.export'])
    const options = await req(exporter, 'GET', '/api/training/console/records/options')
    expect(options.body.canExport).toBe(true)
    const file = await text(exporter, `/api/training/console/records/export?course=${courseId}`)
    expect(file.status, file.text).toBe(200)
    expect(file.text.split('\n')[0]).toBe('Person,Course,Standing,Awarded,Expires')
    expect(file.text).toContain('Dan Exported')
    expect(await rows('SELECT 1 FROM core_audit WHERE action = \'export\' AND ability = \'training.record.export\'')).not.toHaveLength(0)
  })
})

describe('records retention has detached (the anonymous account)', () => {
  // Retention moves an ended record to the one anonymous account; each was a different person's.
  async function detached(manager: Actor) {
    const { courseId } = await liveCourse(manager)
    const ids = [(await award(manager, courseId, 'Lou Lapsed', 5)).recordId, (await award(manager, courseId, 'Mo Lapsed', 5)).recordId]
    await award(manager, courseId, 'Nell Lapsed', 5)
    advanceClock(6 * DAY)
    await env.DB.prepare('UPDATE training_records SET account_id = ?1 WHERE id IN (SELECT value FROM json_each(?2))').bind(ANONYMOUS_ACCOUNT, JSON.stringify(ids)).run()
    return courseId
  }

  it('lists each such record on K5 as the anonymous account, never as one person holding the course', async () => {
    const manager = await someone([...MANAGER, 'training.record.export'])
    const courseId = await detached(manager)
    const lapsed = await req(manager, 'GET', `/api/training/console/records?course=${courseId}&view=lapsed`)
    expect(lapsed.body.rows.map((r: any) => r.personId === ANONYMOUS_ACCOUNT ? `anonymous ${r.name}` : r.name).sort()).toEqual(['Nell Lapsed', 'anonymous null', 'anonymous null'])
    expect(lapsed.body.total).toBe(3)
    expect(names((await req(manager, 'GET', `/api/training/console/records?course=${courseId}&view=lapsed&q=lapsed`)).body)).toEqual(['Nell Lapsed'])
    const file = await text(manager, `/api/training/console/records/export?course=${courseId}&view=lapsed`)
    expect(file.text.split('\n').filter(l => l.startsWith('Former member (anonymised),'))).toHaveLength(2)
  })

  it('leaves the anonymous account out of K7, which lists people', async () => {
    const manager = await someone(MANAGER)
    const courseId = await detached(manager)
    const id = await competency(manager, 'Rigging', courseId)
    const page = await req(manager, 'GET', `/api/training/console/matrix?competency=${id}`)
    expect(page.body.rows.map((r: any) => r.name)).toEqual(['Nell Lapsed'])
  })
})

describe('the matrix (K7)', () => {
  it('says held, expires soon, lapsed or not held in every cell', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager)
    const other = await liveCourse(manager)
    const id = await competency(manager, 'Duty manager', courseId)
    const held = await award(manager, courseId, 'Eve Held')
    const soon = await award(manager, courseId, 'Fin Soon', 20)
    const lapsing = await award(manager, courseId, 'Gus Lapses', 2)
    const neither = await award(manager, other.courseId, 'Hal Neither')
    await competency(manager, 'Box office', other.courseId)
    advanceClock(5 * DAY)

    const page = await req(manager, 'GET', `/api/training/console/matrix?competency=${id}`)
    expect(page.status, JSON.stringify(page.body)).toBe(200)
    expect(page.body.columns.map((c: any) => c.title)).toEqual(['Duty manager'])
    const cells = Object.fromEntries(page.body.rows.map((r: any) => [r.id, r.cells[id]]))
    expect(cells[held.person.accountId!]).toBe('held')
    expect(cells[soon.person.accountId!]).toBe('expiring')
    expect(cells[lapsing.person.accountId!]).toBe('lapsed')
    expect(cells[neither.person.accountId!]).toBeUndefined()

    const all = await req(manager, 'GET', '/api/training/console/matrix?q=neither')
    const hal = all.body.rows.find((r: any) => r.id === neither.person.accountId)
    expect(hal.cells[id]).toBe('not-held')
  })
})

describe('a person\'s training (K6)', () => {
  it('shows their competencies, records and evidence, what the reader may do, and audits the read', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager)
    const id = await competency(manager, 'Stage manager', courseId)
    const { person, recordId } = await award(manager, courseId, 'Ivy Person')

    const seen = await req(manager, 'GET', `/api/training/people/${person.accountId}/training`)
    expect(seen.status, JSON.stringify(seen.body)).toBe(200)
    expect(seen.body.competencies.map((c: any) => c.id)).toEqual([id])
    expect(seen.body.records).toEqual([expect.objectContaining({ id: recordId, courseId, standing: 'current', revoke: true })])
    expect(seen.body.awardable.map((c: any) => c.value)).toContain(courseId)
    expect(await rows('SELECT 1 FROM core_audit WHERE action = \'read\' AND record_type = \'core.account\' AND record_id = ?', person.accountId)).not.toHaveLength(0)

    const viewer = await req(await someone(VIEWER), 'GET', `/api/training/people/${person.accountId}/training`)
    expect(viewer.body.records[0].revoke).toBe(false)
    expect(viewer.body.awardable).toEqual([])
  })
})
