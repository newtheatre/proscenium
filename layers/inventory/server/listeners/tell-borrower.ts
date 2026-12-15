// A loan was approved, declined or cancelled: the borrower is told, and the department of a cancelled request.
import { defineListener } from '#kit'
import { loanCancelled, loanDecided } from '../telling'

export default defineListener(async (event, unit) => {
  const { loanId } = event.payload as { loanId: string }
  if (event.name === 'inventory.loan.cancelled') await loanCancelled(unit, loanId)
  else await loanDecided(unit, loanId, event.name === 'inventory.loan.approved' ? 'approved' : 'declined')
})
