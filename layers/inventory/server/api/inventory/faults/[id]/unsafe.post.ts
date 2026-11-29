// A lead decides whether an open fault keeps the item out of service (F1, F4).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { setUnsafe } from '../../../../faults'
import { unsafeInput, type CloseResult } from '../../../../../shared/faults'

export default defineRoute({
  ability: 'inventory.fault.manage',
  record: event => ['inventory.fault', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: unsafeInput,
}, async (event, { input, unit, actor }) => {
  return await setUnsafe(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!, input.unsafe) satisfies CloseResult
})
