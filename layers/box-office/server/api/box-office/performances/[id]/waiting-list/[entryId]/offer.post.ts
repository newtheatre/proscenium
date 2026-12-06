// Staff offer seats to a waiting place by hand, out of turn or once automatic offers have stopped.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { offerByHand, queueOf } from '../../../../../../waiting-list'
import { fromRequest } from '../../../../../../links'

export default defineRoute({
  ability: 'box-office.waitlist.manage',
  record: event => ['core.performance', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { record, unit }) => {
  await fromRequest(event)
  const entryId = getRouterParam(event, 'entryId', { decode: true })!
  if (!(await queueOf(record!.id!)).some(e => e.id === entryId)) refuse('box-office.waitlist.not-found', 'There is no such place on this waiting list.', { status: 404 })
  await offerByHand(unit.view(), entryId)
  return { offered: true }
})
