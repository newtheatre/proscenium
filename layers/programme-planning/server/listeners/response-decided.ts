// PP-11, E5: a proposal declined in the call's review leaves the board; approving is accept-entry's.
import { defineListener } from '#kit'
import { settleEntry } from '../call'

export default defineListener(async (event, unit) => {
  const { responseId, outcome } = event.payload as { responseId: string, outcome: 'approved' | 'declined' }
  if (outcome === 'declined') await settleEntry(unit, responseId, 'declined')
})
