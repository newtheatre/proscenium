// Inside now at a drop-in performance, from the door counter (BO-74); timed performances say nothing,
// as their In already counts the tickets scanned.
import { first, useSetting } from '#kit'
import { headcountFor } from '../../headcount'
import { fullness } from '../../../shared/headcount'

export default {
  label: 'box-office.figures.inside',
  ability: 'box-office.ticket.admit',
  order: 25, // not-policy: its place among the other modules' figures
  async read(performanceId: string) {
    const shape = await first<{ shape: string }>('SELECT shape FROM core_performances WHERE id = ?', performanceId)
    if (shape?.shape !== 'drop-in') return null
    const count = (await headcountFor([performanceId]))[performanceId]!
    const state = fullness(count.inside, count.capacity, await useSetting('box-office.door.full-warning') as number) === 'ok' ? 'ok' as const : 'attention' as const
    return { value: count.inside, state, to: `/live/door/${encodeURIComponent(performanceId)}` }
  },
}
