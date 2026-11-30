// Daily (EL-32): each final election past a retention period is pruned in its own unit.
import { defineTask, inOwnUnits } from '#kit'
import { duePrunes, pruneElection } from '../prune'

export default defineTask(async () => {
  await inOwnUnits(await duePrunes(), (unit, due) => pruneElection(unit, due), { event: 'elections.prune-failed', what: 'prune' })
})
