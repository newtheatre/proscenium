// EL-02 to EL-04: one election for the console: its timetable, contests, officials and what happens next.
import { getRouterParam } from 'h3'
import { can, defineRoute } from '#kit'
import { accountLabel } from '#modules/core'
import { contestsOf } from '../../contests'
import { requireElection } from '../../elections'
import { officialsOf } from '../../officials'
import { nextStep } from '../../timetable'

export default defineRoute({
  ability: 'elections.election.view',
  record: event => ['elections.election', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const election = await requireElection(record!.id)
  const [contests, officials, manage, run] = await Promise.all([
    contestsOf(election.id, { withdrawn: true }), officialsOf(election.id),
    can(actor, 'elections.election.manage'), can(actor, 'elections.election.run', ['elections.election', election.id]),
  ])
  const named = await Promise.all(officials.map(async o => ({ ...o, name: await accountLabel(o.accountId) })))
  return { election, contests, officials: named, next: nextStep(election)?.to ?? null, mayManage: manage.allowed, mayRun: run.allowed }
})
