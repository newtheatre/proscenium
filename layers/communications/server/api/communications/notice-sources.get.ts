// S5's first step: the audience sources a notice may go to, on either side.
import { defineRoute } from '#kit'
import { audienceSources } from '../../sources'

export default defineRoute({ ability: 'communications.notice.send', rateLimit: 'default' }, async () => {
  const sources = (await audienceSources()).filter(s => s.notices)
  return { sources: sources.map(s => ({ key: s.key, label: s.label, side: s.sideOf ? null : s.side, parameters: s.parameters, notices: true })) }
})
