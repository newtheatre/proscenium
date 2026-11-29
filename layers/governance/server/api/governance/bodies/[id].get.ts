// The Body screen: one body, archived or not, with its posts, holders and empty seats.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { committeeView } from '../../../committee'

export default defineRoute({
  ability: 'governance.term.view',
  record: event => ['governance.body', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const [[view], manage] = await Promise.all([committeeView(actor, record!.id), can(actor, 'governance.body.manage')])
  return { ...view!, mayManageBody: manage.allowed }
})
