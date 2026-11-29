// Closes a fault as repaired or written off (F2, F3, INV-37). The answer says whether the item came
// back and, if not, what still holds it out (F4).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { closeFault } from '../../../../faults'
import { closeInput, type CloseResult } from '../../../../../shared/faults'

export default defineRoute({
  ability: 'inventory.fault.manage',
  record: event => ['inventory.fault', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: closeInput,
}, async (event, { input, unit, actor }) => {
  return await closeFault(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!, input) satisfies CloseResult
})
