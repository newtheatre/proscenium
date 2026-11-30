// S2's Content tab: the campaign's saved words, rendered as core sends them, in the viewer's name.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { campaignById, previewNotice } from '../../../../campaigns'

export default defineRoute({ ability: 'communications.campaign.read', record: e => ['communications.campaign', getRouterParam(e, 'id')], rateLimit: 'default' }, async (event, { actor }) => {
  const row = await campaignById(getRouterParam(event, 'id') ?? '')
  return await previewNotice(actor, { subject: row.subject ?? '', preheader: row.preheader ?? '', body: row.body ?? '', campaignId: row.id })
})
