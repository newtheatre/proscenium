// RH-08: units made from pasted lines; labels the breakdown already has are skipped and named.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { parseUnitLines, unitImport } from '../../../../../../shared/units'
import { addUnits } from '../../../../../units'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: unitImport,
}, async (event, { input, unit }) => {
  const { ids, skipped } = await addUnits(unit.view(), getRouterParam(event, 'id')!, parseUnitLines(input.lines))
  return { made: ids.length, skipped }
})
