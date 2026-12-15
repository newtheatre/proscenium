// GV-23.3: Your meetings: each meeting the reader is on the list for, coming ones first.
import { defineRoute } from '#kit'
import { myMeetings } from '../../../meetings/mine'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
}, async (_event, { actor }) => ({ meetings: actor.kind === 'person' && actor.accountId ? await myMeetings(actor.accountId) : [] }))
