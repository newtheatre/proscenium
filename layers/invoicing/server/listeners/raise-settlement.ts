// IE-25: a settlement approved is drafted as a bill or an invoice from Companies' lines, for a person to check.
import { defineListener } from '#kit'
import { raiseFrom } from '../owners'

export default defineListener(async (event, unit) => {
  await raiseFrom(unit, 'companies', 'settlement', event.payload.settlementId as string)
})
