// S2's image block: an image uploaded to the draft's slot and described, put to use; answers the line to write.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { campaignById, requireNoticeSource } from '../../../../campaigns'
import { addImage } from '../../../../images'
import { imageInput } from '../../../../inputs'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id', { decode: true })], rateLimit: 'write', input: imageInput }, async (event, { input, actor, unit }) => {
  const id = getRouterParam(event, 'id', { decode: true }) ?? ''
  await requireNoticeSource(actor, await campaignById(id))
  return { line: await addImage(unit.view(), id, input.fileId) }
})
