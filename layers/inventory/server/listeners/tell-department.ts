// A loan or pull list is waiting: whoever may approve it is told once.
import { defineListener } from '#kit'
import { loanRequested } from '../telling'

export default defineListener(async (event, unit) => {
  await loanRequested(unit, (event.payload as { loanId: string }).loanId)
})
