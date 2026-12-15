// GV-23: the meetings of every body the reader may see, upcoming first; drafts only for managers.
import { defineRoute } from '#kit'
import { listMeetings } from '../../../meetings/rows'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
}, async (_event, { actor }) => listMeetings(actor))
