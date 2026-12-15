// BC-18: a licence fee due or withdrawn; one waiting for the production's budget is left to a job.
import { defineListener } from '#kit'
import { settleFee } from '../licence-fees'

export default defineListener(async (event, unit) => {
  if (await settleFee(unit, event) === 'waiting') unit.enqueue('budgets.licence-fee', { eventId: event.id })
})
