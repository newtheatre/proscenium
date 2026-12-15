// Companies part 5: a settlement superseded before its document was issued; the draft raised from it goes.
import { defineListener } from '#kit'
import { withdrawRaised } from '../owners'

export default defineListener(async (event, unit) => {
  await withdrawRaised(unit, 'companies', 'settlement', event.payload.settlementId as string)
})
