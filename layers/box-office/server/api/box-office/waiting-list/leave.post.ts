// Leaving a waiting list from the link in its joining email; an open offer is given up with it.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { leaveWaitingList } from '../../../waiting-list'

export default defineRoute({ public: true, rateLimit: 'public-form', input: z.object({ token: z.string().min(16).max(128) }).strict() }, (_event, { input, unit }) => leaveWaitingList(unit.view(), input.token)) // not-policy: token length bounds
