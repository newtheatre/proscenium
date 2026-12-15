// A4: the booker hears of a confirm that could be undone once its Undo has passed. Safe to repeat.
import { defineJob } from '#kit'
import { tellConfirmed } from '../decisions'

export default defineJob<{ bookingId: string, decidedAt: number }>(async (payload, unit) => {
  await tellConfirmed(unit, payload.bookingId, payload.decidedAt)
})
