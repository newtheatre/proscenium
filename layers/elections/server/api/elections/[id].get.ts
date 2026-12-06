// EL-02 to EL-04: one election for the console: its timetable, contests, officials and what happens next.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { accountLabel } from '#modules/core'
import { contestsOf } from '../../contests'
import { describeSubject } from '../../subjects'
import { requireElection } from '../../elections'
import { officialsOf } from '../../officials'
import { entitledAccounts } from '../../entitled'
import { nextStep } from '../../timetable'
import { turnoutOf } from '../../voting'

export default defineRoute({
  ability: 'elections.election.view',
  record: event => ['elections.election', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const election = await requireElection(record!.id)
  const [contests, officials, manage, run, counts, checkIn] = await Promise.all([
    contestsOf(election.id, { withdrawn: true }), officialsOf(election.id),
    can(actor, 'elections.election.manage'), can(actor, 'elections.election.run', ['elections.election', election.id]),
    can(actor, 'elections.count.view', ['elections.election', election.id]),
    can(actor, 'elections.register.check-in', ['elections.election', election.id]),
  ])
  const turnout = counts.allowed ? await turnoutOf(election, async () => (await entitledAccounts(election)).size) : null
  const named = await Promise.all(officials.map(async o => ({ ...o, name: await accountLabel(o.accountId) })))
  const withSubjects = await Promise.all(contests.map(async c => ({ ...c, subject: await describeSubject(c.subjectRef) })))
  return { election, contests: withSubjects, officials: named, next: nextStep(election)?.to ?? null, mayManage: manage.allowed, mayRun: run.allowed, mayCheckIn: checkIn.allowed, turnout }
})
