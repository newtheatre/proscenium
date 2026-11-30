// COM-21: a production's Messages tab, its notices and whom a new one may go to from here.
import { getRouterParam } from 'h3'
import { can, defineRoute, first, refuse } from '#kit'
import { noticeChoices } from '../../../../about'
import { listNotices } from '../../../../campaigns'
import type { ProductionMessages } from '../../../../../shared/views'

export default defineRoute({ ability: 'communications.campaign.read', rateLimit: 'default' }, async (event, { actor }): Promise<ProductionMessages> => {
  const id = getRouterParam(event, 'id') ?? ''
  if (!await first('SELECT 1 FROM core_productions WHERE id = ?', id)) refuse('core.not-found', 'There is no such production.', { status: 404 })
  const canSend = (await can(actor, 'communications.notice.send')).allowed
  return { notices: await listNotices(id), canSend, choices: canSend ? await noticeChoices(actor, id) : [] }
})
