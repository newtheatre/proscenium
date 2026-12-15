// Saving the Stream account switches Stream on in core.video.player-hosts, so lesson pages may frame
// its player (part 5). Clearing the account leaves the list alone: other modules may use Stream.
import { changeSetting, defineListener, useSetting, type UnitView } from '#kit'

async function allowStream(unit: UnitView): Promise<void> {
  if (!(await useSetting('training.videos.stream-account'))) return
  const hosts = await useSetting('core.video.player-hosts') as string[]
  if (!hosts.includes('stream')) await changeSetting(unit, 'core.video.player-hosts', [...hosts, 'stream'], { reason: 'Training plays uploaded lesson videos from Stream.' })
}

export default defineListener(async (event, unit) => {
  if (event.payload.key === 'training.videos.stream-account') await allowStream(unit)
})
