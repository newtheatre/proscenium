// GV-23.5, 23.6, M5, M6: mark the meeting held, with its quorum line, and open its minutes.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { markHeld } from '../../../../meetings/minutes'
import { requireMeeting } from '../../../../meetings/rows'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}),
}, async (_event, { actor, record, unit }) => markHeld(unit.view(), actor, await requireMeeting(record!.id)))
