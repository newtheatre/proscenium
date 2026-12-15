// The Committee screen: every live body with its posts, holders and empty seats, and for whoever
// manages bodies the archived ones too, so one can be restored from its settings panel.
import { can, defineRoute } from '#kit'
import { listBodies } from '../../bodies'
import { committeeView } from '../../committee'

export default defineRoute({ ability: 'governance.term.view', rateLimit: 'default' }, async (_event, { actor }) => {
  const [bodies, manage] = await Promise.all([committeeView(actor), can(actor, 'governance.body.manage')])
  const archived = manage.allowed ? (await listBodies()).filter(b => b.archived) : []
  return { bodies, archived, mayManageBodies: manage.allowed }
})
