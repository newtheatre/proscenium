// RH-08: one unit, added at the end of the breakdown.
import { getRouterParam } from 'h3'
import { defineRoute, refuse } from '#kit'
import { unitInput } from '../../../../../../shared/units'
import { addUnits } from '../../../../../units'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: unitInput,
}, async (event, { input, unit }) => {
  const { ids } = await addUnits(unit.view(), getRouterParam(event, 'id')!, [input])
  if (!ids.length) refuse('rehearsals.unit-label-taken', 'Another unit already has this label.', { status: 409, fields: { label: 'Another unit already has this label.' } })
  return { unitId: ids[0] }
})
