// RH-09, U2: who is in a unit, as a whole set, from the production's team only.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { unitPeopleInput } from '../../../../../../../shared/units'
import { setUnitPeople } from '../../../../../../units'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: unitPeopleInput,
}, async (event, { input, unit }) => setUnitPeople(unit.view(), getRouterParam(event, 'id', { decode: true })!, getRouterParam(event, 'unit', { decode: true })!, input))
