// Records an inspection of one item, or corrects one by superseding it (INV-29 to INV-33, N2, N5, N6,
// N8, N9). The answer says whether the item came back and, if not, what still holds it out (F4).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { recordInspection } from '../../../../inspections'
import { recordInput, type RecordResult } from '../../../../../shared/inspections'

export default defineRoute({
  ability: 'inventory.inspection.record',
  record: event => ['inventory.item', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: recordInput,
}, async (event, { input, unit, actor }) => {
  return await recordInspection(unit.view(), actor, { ...input, itemId: getRouterParam(event, 'id')! }) satisfies RecordResult
})
