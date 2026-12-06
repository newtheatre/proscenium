// The audience sources a list or a notice may take its people from, on one side (part 4), for the pickers.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { SIDES } from '../../../shared/codes'
import { audienceSources } from '../../sources'

export default defineRoute({ ability: 'communications.list.manage', rateLimit: 'default' }, async (event) => {
  const side = getQuery(event).side
  const sources = await audienceSources(SIDES.find(s => s === side))
  return { sources: sources.map(s => ({ key: s.key, label: s.label, side: s.sideOf ? null : s.side, parameters: s.parameters, notices: s.notices })) }
})
