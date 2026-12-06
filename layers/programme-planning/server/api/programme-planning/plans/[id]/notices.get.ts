// Screen 10, N5: who would be told what if Tell acts were pressed now.
import { getRouterParam } from 'nuxt/server'
import { defineRoute, useSetting } from '#kit'
import { dueNotices } from '../../../../notices'

export default defineRoute({
  ability: 'programme-planning.plan.publish',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const due = await dueNotices(record!.id)
  return {
    mode: await useSetting('programme-planning.notices.send'),
    notices: due.map(n => ({ entryId: n.entryId, title: n.title, kind: n.kind, lines: n.lines, recipients: n.recipients.map(r => r.name ?? '') })),
  }
})
