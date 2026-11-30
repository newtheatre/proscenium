// Screen 14b: every nomination in the election for its officials. A rejection's reason is the
// nominee's, so only whoever may decide sees it (N5).
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { accountLabel } from '#modules/core'
import { requireElection } from '../../../elections'
import { nominationsOf } from '../../../nominations'

export default defineRoute({
  ability: 'elections.election.view',
  record: event => ['elections.election', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const election = await requireElection(record!.id)
  const run = await can(actor, 'elections.election.run', ['elections.election', election.id])
  const rows = await nominationsOf(election.id)
  const nominations = await Promise.all(rows.map(async n => ({ ...n, rejectionReason: run.allowed ? n.rejectionReason : null, name: await accountLabel(n.accountId) })))
  return { nominations, mayDecide: run.allowed }
})
