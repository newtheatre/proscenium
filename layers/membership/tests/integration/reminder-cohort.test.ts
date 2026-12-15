// The renewal reminders for a whole cohort: a theatre whose memberships all end on one day opens
// everyone's renewal window on one day, and each member is told, once, about their own membership.
import { beforeAll, expect, it } from 'vitest'
import { changeSetting, createUnit, setClock } from '#kit'
import { inContext, rows } from '../../../../tests/integration/helpers'
import sendReminders from '../../server/tasks/send-reminders'
import { NOV_17, applicant, ready, req, scheme } from './stage'

const COHORT = 30

const runReminders = () => inContext(async () => {
  const unit = createUnit()
  await sendReminders(unit.view(), { dueAt: Date.now() })
  await unit.commit()
}, { kind: 'job' } as never)

beforeAll(async () => {
  await ready()
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.site.origin', 'https://theatre.example', { reason: 'test', confirm: true })
    await unit.commit()
  })
})

it('tells every member of a cohort whose window opens on the same day, once each', async () => {
  setClock(NOV_17)
  const id = await scheme({ renewalOpensDays: 30, graceDays: 10 })
  await req('POST', `/api/membership/schemes/${id}/state`, { to: 'open' })
  const joined: string[] = []
  for (let i = 0; i < COHORT; i++) {
    const made = await req('POST', `/api/membership/schemes/${id}/join`, {}, await applicant(`Cohort ${i}`))
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    joined.push(made.body.membershipId)
  }
  setClock(Date.parse('2027-10-17T12:00:00Z'))
  await runReminders()
  await runReminders()

  const told = await rows<{ subject_id: string, n: number }>(
    'SELECT subject_id, count(*) AS n FROM core_notifications WHERE type_key = \'membership.renewal-open\' AND subject_id IN (SELECT value FROM json_each(?)) GROUP BY subject_id', JSON.stringify(joined))
  expect(told.map(t => t.subject_id).sort()).toEqual([...joined].sort())
  expect(told.every(t => t.n === 1)).toBe(true)
  const marked = await rows<{ n: number }>('SELECT count(*) AS n FROM membership_memberships WHERE last_reminder = \'window-open\' AND id IN (SELECT value FROM json_each(?))', JSON.stringify(joined))
  expect(marked[0]!.n).toBe(COHORT)
})
