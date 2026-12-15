// FH-48's soft use of Availability: each volunteer's level over a shift's times, through
// front-of-house.person-levels. With no contributor, too wide a read or a failing one, no levels show.
import { log, usePoint, type Actor } from '#kit'
import type { PersonLevel, PersonLevels } from './points/person-levels'

export interface LevelWindow { accountId: string, from: number, to: number }

const MAX_PEOPLE = 200 // not-policy: the contract's ceiling on one read
const MAX_SPAN = 62 * 86_400_000 // not-policy: the contract's widest window
// The level a window shows is the most telling one any part of it has.
const RANK: Record<PersonLevel, number> = { free: 0, unknown: 1, maybe: 2, busy: 3 } // not-policy: an order, not a number

/** For each window (by its index), the person's level over it, or null where none can be read. */
export async function levelsOver(windows: LevelWindow[], viewer: Actor): Promise<(PersonLevel | null)[]> {
  const none = windows.map(() => null)
  const [source] = await usePoint<PersonLevels>('front-of-house.person-levels')
  const people = [...new Set(windows.map(w => w.accountId))]
  if (!source || !people.length || people.length > MAX_PEOPLE || !viewer.accountId) return none
  const from = Math.min(...windows.map(w => w.from))
  const to = Math.max(...windows.map(w => w.to))
  if (to <= from || to - from > MAX_SPAN) return none
  try {
    const { blocks } = await source.value.levels(people, from, to, viewer)
    return windows.map((w) => {
      const over = blocks.filter(b => b.accountId === w.accountId && b.from < w.to && b.to > w.from)
      return over.length ? over.reduce((worst, b) => RANK[b.level] > RANK[worst] ? b.level : worst, 'free' as PersonLevel) : null
    })
  }
  catch (error) {
    log.warn('front-of-house.levels.failed', { error: String((error as Error)?.message ?? error) })
    return none
  }
}
