// Daily at 06:00 (H1, H5): packs open for posts whose term or year ends soon, then packs still open
// when the outgoing holder's grace ends are made ready. Each pack is its own unit.
import { defineTask, inOwnUnits } from '#kit'
import { duePacks, openPack, packsPastGrace } from '../handover/open'
import { markReady } from '../handover/write'

export default defineTask(async () => {
  await inOwnUnits(await duePacks(), openPack, { event: 'governance.handovers-failed', what: 'open' })
  await inOwnUnits(await packsPastGrace(), markReady, { event: 'governance.handovers-failed', what: 'ready' })
})
