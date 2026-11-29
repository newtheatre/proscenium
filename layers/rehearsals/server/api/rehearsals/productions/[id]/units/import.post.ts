// RH-08: units made from pasted lines; labels the breakdown already has are skipped and named.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { parseUnitLines, unitImport } from '../../../../../../shared/units'
import { addUnits } from '../../../../../units'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: unitImport,
}, async (event, { input, unit }) => {
  const { ids, skipped } = await addUnits(unit.view(), getRouterParam(event, 'id', { decode: true })!, parseUnitLines(input.lines))
  return { made: ids.length, skipped }
})
