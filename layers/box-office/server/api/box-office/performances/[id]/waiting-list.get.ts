// The waiting list's queue for a performance, for staff (part 6, "Waiting list", within Performance set-up).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { queueOf } from '../../../../waiting-list'

export default defineRoute({
  ability: 'box-office.waitlist.manage',
  record: event => ['core.performance', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => ({ entries: await queueOf(record!.id!) }))
