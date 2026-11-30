// S4 Notices: each with what it is about and why, newest first, and whether the viewer may write one.
import { can, defineRoute } from '#kit'
import { listNotices } from '../../../campaigns'

export default defineRoute({ ability: 'communications.campaign.read', rateLimit: 'default' }, async (_event, { actor }) => {
  return { notices: await listNotices(), canSend: (await can(actor, 'communications.notice.send')).allowed }
})
