// PP-11, E6: the proposer withdrew, so a candidate leaves the board; a decided entry is the programmer's.
import { defineListener } from '#kit'
import { settleEntry } from '../call'

export default defineListener(async (event, unit) => {
  const { responseId } = event.payload as { responseId: string }
  await settleEntry(unit, responseId, 'withdrawn')
})
