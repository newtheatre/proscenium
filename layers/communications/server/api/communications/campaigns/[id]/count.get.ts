// S5's confirm step: how many people the notice's source chooses now. Counts only, never names.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { audienceCount } from '../../../../campaigns'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id', { decode: true })], rateLimit: 'default' }, async (event) => {
  return { count: await audienceCount(getRouterParam(event, 'id', { decode: true }) ?? '') }
})
