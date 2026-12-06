// The details a theatre keeps about its members (MEM-34): a record-mode form attached in the slot
// membership.member-fields for every membership, filled in by the holder on My membership and by
// staff who hold membership.membership.fields, and nobody else; and shown as columns of the members list to them.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, setClock } from '#kit'
import { inContext, person, rows, setModule } from '../../../../tests/integration/helpers'
import sweepMemberships from '../../server/tasks/sweep-memberships'
import { OPEN, definition, publish, question, ready as formsReady, req as forms } from '../../../forms/tests/integration/stage'
import { NOV_17, applicant, officer, ready, req, scheme } from './stage'

const SLOT = 'membership.member-fields'
let formId = ''
beforeAll(async () => {
  await formsReady()
  await ready()
  await setModule('forms', true)
})
afterAll(() => setClock(NOV_17))

describe('details kept about members', () => {
  it('are filled in by the holder and by staff who may, and by nobody else', async () => {
    const made = await forms('POST', '/api/forms/forms', { title: 'Course and year', mode: 'record' })
    formId = made.body.formId as string
    expect((await publish(formId, definition(question('course', { dataClass: 'personal' }), question('year', { type: 'number' })))).status).toBe(200)
    expect((await forms('PUT', `/api/forms/slots/${SLOT}/*/${formId}`, OPEN)).status).toBe(403)
    expect((await forms('PUT', `/api/forms/slots/${SLOT}/*/${formId}`, OPEN, officer)).status).toBe(200)

    const id = await scheme()
    expect((await req('POST', `/api/membership/schemes/${id}/state`, { to: 'open' })).status).toBe(200)
    const eve = await applicant('Eve Holder')
    const { membershipId } = (await req('POST', `/api/membership/schemes/${id}/join`, {}, eve)).body
    expect((await req('GET', '/api/membership/mine', undefined, eve)).body.fields).toBe(true)

    const mine = await forms('GET', `/api/forms/records/${SLOT}/${membershipId}`, undefined, eve)
    expect(mine.status, JSON.stringify(mine.body)).toBe(200)
    expect((await forms('PUT', `/api/forms/records/${SLOT}/${membershipId}/${formId}`, { answers: { course: 'Drama', year: 2 }, revision: 0 }, eve)).body).toEqual({ revision: 1 })

    const stranger = await applicant('Sam Stranger')
    expect((await forms('GET', `/api/forms/records/${SLOT}/${membershipId}`, undefined, stranger)).status).toBe(403)
    const viewer = person(['membership.membership.view'])
    expect((await forms('GET', `/api/forms/records/${SLOT}/${membershipId}`, undefined, viewer)).status).toBe(403)
    expect((await req('GET', `/api/membership/memberships/${membershipId}`, undefined, viewer)).body.canEditFields).toBe(false)
    const clerk = person(['membership.membership.fields'])
    expect((await req('GET', `/api/membership/memberships/${membershipId}`, undefined, clerk)).body.canEditFields).toBe(true)
    expect((await forms('PUT', `/api/forms/records/${SLOT}/${membershipId}/${formId}`, { answers: { course: 'Drama', year: 3 }, revision: 1 }, clerk)).body).toEqual({ revision: 2 })

    // MEM-26: the members list shows them as columns, to those who may read them.
    const reader = person(['membership.membership.view', 'membership.membership.fields'])
    expect((await req('GET', '/api/membership/members/access', undefined, reader)).body.fieldColumns).toEqual([{ key: 'field:course', label: expect.any(String) }, { key: 'field:year', label: expect.any(String) }])
    const row = (await req('GET', `/api/membership/members?scheme=${id}`, undefined, reader)).body.rows[0]
    expect(row).toMatchObject({ 'id': membershipId, 'field:course': 'Drama', 'field:year': '3' })
    expect((await req('GET', '/api/membership/members/access', undefined, viewer)).body.fieldColumns).toEqual([])
    expect(Object.keys((await req('GET', `/api/membership/members?scheme=${id}`, undefined, viewer)).body.rows[0])).not.toContain('field:course')
  })

  it('are erased for a whole cohort past retention in one sweep (MEM-34)', async () => {
    // The slot holds the form the first test attached.
    setClock(NOV_17)
    const id = await scheme()
    expect((await req('POST', `/api/membership/schemes/${id}/state`, { to: 'open' })).status).toBe(200)
    const ids: string[] = []
    for (let i = 0; i < 20; i++) {
      const who = await applicant(`Cohort Holder ${i}`)
      const { membershipId } = (await req('POST', `/api/membership/schemes/${id}/join`, {}, who)).body
      expect((await forms('PUT', `/api/forms/records/${SLOT}/${membershipId}/${formId}`, { answers: { course: 'Drama' }, revision: 0 }, who)).status).toBe(200)
      ids.push(membershipId)
    }
    // Lapsed on 2027-11-16; the default retention is six years.
    setClock(Date.parse('2033-11-20T12:00:00Z'))
    await inContext(async () => {
      const unit = createUnit()
      await sweepMemberships(unit.view(), { dueAt: Date.now() })
      await unit.commit()
    }, { kind: 'job' } as never)
    const left = await rows<{ n: number }>("SELECT count(*) AS n FROM forms_responses WHERE subject_id IN (SELECT value FROM json_each(?)) AND state = 'submitted'", JSON.stringify(ids))
    expect(left[0]!.n).toBe(0)
    const kept = await rows<{ n: number }>("SELECT count(*) AS n FROM forms_answers a JOIN forms_responses r ON r.id = a.response_id WHERE r.subject_id IN (SELECT value FROM json_each(?)) AND a.value_text = 'Drama'", JSON.stringify(ids))
    expect(kept[0]!.n).toBe(0)
  })
})
