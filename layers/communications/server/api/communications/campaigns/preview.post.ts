// S2's live preview: the words as typed, rendered by core as it would send them. Writes nothing.
import { defineRoute } from '#kit'
import { previewNotice } from '../../../campaigns'
import { previewInput } from '../../../inputs'

export default defineRoute({ ability: 'communications.notice.send', rateLimit: 'default', input: previewInput }, async (_event, { input, actor }) => {
  return await previewNotice(actor, input)
})
