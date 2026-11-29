// GV-23.3: the meeting as a calendar file, from the agenda email. The key only the server can make
// for this meeting opens this file and nothing else, so no sign-in is needed.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { calendarKey, meetingFile } from '../../../../meetings/calendar'

export default defineRoute({
  public: true,
  rateLimit: 'default',
  input: z.object({ k: z.string().min(1).max(200) }).strict(), // not-policy: shape bound
}, async (event, { input }) => {
  const id = getRouterParam(event, 'id', { decode: true }) ?? ''
  if (input.k !== await calendarKey(id)) refuse('core.not-found', 'There is nothing here.', { status: 404 })
  const file = await meetingFile(id)
  if (!file) refuse('core.not-found', 'There is nothing here.', { status: 404 })
  for (const [name, value] of Object.entries({ 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="meeting.ics"', 'cache-control': 'private, no-store' })) event.res.headers.set(name, String(value))
  return file
})
