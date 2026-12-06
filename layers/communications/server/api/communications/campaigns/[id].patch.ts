// COM-12: a draft's name, subject, preheader, body and reason. Frozen once it leaves draft.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { changeDraft } from '../../../campaigns'
import { campaignChangeInput } from '../../../inputs'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id', { decode: true })], rateLimit: 'write', input: campaignChangeInput }, async (event, { input, actor, unit }) => {
  await changeDraft(unit.view(), actor, getRouterParam(event, 'id', { decode: true }) ?? '', input)
  return { saved: true }
})
