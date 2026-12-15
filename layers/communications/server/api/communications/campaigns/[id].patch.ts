// COM-12: a draft's name, subject, preheader, body and reason. Frozen once it leaves draft.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { changeDraft } from '../../../campaigns'
import { campaignChangeInput } from '../../../inputs'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id')], rateLimit: 'write', input: campaignChangeInput }, async (event, { input, actor, unit }) => {
  await changeDraft(unit.view(), actor, getRouterParam(event, 'id') ?? '', input)
  return { saved: true }
})
