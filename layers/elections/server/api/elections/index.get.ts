// EL-02: the console's elections list, newest voting first, with turnout for whoever may see counts (R4).
import { can, defineRoute } from '#kit'
import { listElections } from '../../elections'
import { listTurnout } from '../../voting'

export default defineRoute({
  ability: 'elections.election.view',
  rateLimit: 'default',
}, async (_event, { actor }) => {
  const [elections, manage] = await Promise.all([listElections(), can(actor, 'elections.election.manage')])
  const shown = await Promise.all(elections.map(async e => (await can(actor, 'elections.count.view', ['elections.election', e.id])).allowed))
  const turnout = await listTurnout(elections.filter((_, i) => shown[i]))
  return { elections: elections.map(e => ({ ...e, turnout: turnout.get(e.id) ?? null })), mayManage: manage.allowed }
})
