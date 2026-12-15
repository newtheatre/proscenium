// Every five minutes (BAR-21): openings left open close themselves, each in its own unit. One held
// open by a payment in hand or a floating tab is left for a person, and the console home says so.
import { defineTask, inOwnUnits } from '#kit'
import { closeStale, staleOpenings } from '../openings'

export default defineTask(async () => {
  const stale = (await staleOpenings()).filter(o => !o.held)
  await inOwnUnits(stale, closeStale, { event: 'bar.close-openings-failed', what: 'close' })
})
