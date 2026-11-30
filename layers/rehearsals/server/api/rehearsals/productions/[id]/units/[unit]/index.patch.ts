// A unit's label, name, group, pages, running time, or cutting it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { unitChange } from '../../../../../../../shared/units'
import { changeUnit } from '../../../../../../units'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: unitChange,
}, async (event, { input, unit }) => {
  await changeUnit(unit.view(), getRouterParam(event, 'id', { decode: true })!, getRouterParam(event, 'unit', { decode: true })!, input)
  return { ok: true }
})
