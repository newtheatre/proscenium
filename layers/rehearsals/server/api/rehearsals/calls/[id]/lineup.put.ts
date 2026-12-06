// RH-14, U5: a call's running order and people on their own, or a published call brought up to date with its units.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { lineupChange } from '../../../../../shared/calls'
import { changeLineup, requireCall } from '../../../../calls'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['rehearsals.call', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: lineupChange,
}, async (event, { input, unit, actor }) => changeLineup(unit.view(), actor, await requireCall(getRouterParam(event, 'id', { decode: true })!), input))
