// S2's image block: an image uploaded to the draft's slot and described, put to use; answers the line to write.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { addImage } from '../../../../images'
import { imageInput } from '../../../../inputs'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id')], rateLimit: 'write', input: imageInput }, async (event, { input, unit }) => {
  return { line: await addImage(unit.view(), getRouterParam(event, 'id') ?? '', input.fileId) }
})
