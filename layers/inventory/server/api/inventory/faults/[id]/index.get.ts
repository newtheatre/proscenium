// One fault (S8, INV-37): what is wrong, who reported it, its photos and what was done.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { faultPage } from '../../../../fault-reading'
import type { FaultPage } from '../../../../../shared/faults'

export default defineRoute({
  ability: 'inventory.fault.manage',
  record: event => ['inventory.fault', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event) => {
  return await faultPage(getRouterParam(event, 'id', { decode: true })!) satisfies FaultPage
})
