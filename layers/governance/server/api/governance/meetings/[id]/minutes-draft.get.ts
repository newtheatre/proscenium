// GV-23.6: the minutes' starting point, in Markdown, to write up and upload as the first version.
import { getRouterParam } from 'nuxt/server'
import { defineRoute, first } from '#kit'
import { minutesDraft } from '../../../../meetings/minutes'
import { requireMeeting } from '../../../../meetings/rows'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const meeting = await requireMeeting(record!.id)
  const body = await first<{ quorum: number | null }>('SELECT quorum FROM governance_bodies WHERE id = ?', meeting.bodyId)
  return { markdown: await minutesDraft({ ...meeting, quorum: body?.quorum ?? null }) }
})
