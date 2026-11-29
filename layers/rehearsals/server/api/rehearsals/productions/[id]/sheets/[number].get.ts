// P6 (RH-35): an issued call sheet laid out for printing, for anyone who may view the schedule.
import { getRouterParam } from 'h3'
import { defineRoute, refuse } from '#kit'
import { printedSheet } from '../../../../../sheet-view'

export default defineRoute({
  ability: 'rehearsals.schedule.view',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (event) => {
  const number = Number(getRouterParam(event, 'number'))
  if (!Number.isInteger(number) || number < 1) refuse('core.not-found', 'There is no such call sheet.', { status: 404 })
  return printedSheet(getRouterParam(event, 'id')!, number)
})
