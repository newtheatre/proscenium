// The Committee screen: every live body with its posts, holders and empty seats.
import { can, defineRoute } from '#kit'
import { committeeView } from '../../committee'

export default defineRoute({ ability: 'governance.term.view', rateLimit: 'default' }, async (_event, { actor }) => {
  const [bodies, manage] = await Promise.all([committeeView(actor), can(actor, 'governance.body.manage')])
  return { bodies, mayManageBodies: manage.allowed }
})
