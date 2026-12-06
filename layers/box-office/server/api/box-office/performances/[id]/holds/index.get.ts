// A performance's staff holds (BO-36): the places still held, by label, part of the house and end,
// and the parts of the house a new hold can be placed in, with how many are free there now.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { holdBands, staffHolds } from '../../../../../staff-holds'

export default defineRoute({
  ability: 'box-office.hold.manage',
  record: event => ['core.performance', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const [holds, bands] = await Promise.all([staffHolds(record!.id), holdBands(record!.id)])
  return { holds, bands }
})
