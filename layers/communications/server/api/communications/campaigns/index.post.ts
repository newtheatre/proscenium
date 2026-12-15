// S5's first step (COM-20): a draft notice to one audience source that allows notices.
import { defineRoute } from '#kit'
import { createNotice } from '../../../campaigns'
import { noticeInput } from '../../../inputs'

export default defineRoute({ ability: 'communications.notice.send', rateLimit: 'write', idempotent: true, input: noticeInput }, async (_event, { input, actor, unit }) => {
  return { campaignId: await createNotice(unit.view(), actor, input) }
})
