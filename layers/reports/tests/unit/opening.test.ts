// What a report opens on (K5) and how it names a performance's row (K6): the season holding today,
// and a performance by its date alone where the report is about its production.
import { describe, expect, it } from 'vitest'
import { currentSeason } from '../../shared/reports'
import { recordRow } from '../../shared/table'

const season = (id: string, startsOn: string, endsOn: string) => ({ id, startsOn, endsOn })

describe('the season a report opens on (K5)', () => {
  const seasons = [season('autumn', '2026-09-01', '2026-12-31'), season('spring', '2027-01-01', '2027-04-30'), season('last', '2026-01-01', '2026-07-31')]

  it('is the season holding today', () => {
    expect(currentSeason(seasons, '2026-12-06')).toBe('autumn')
    expect(currentSeason(seasons, '2027-01-01')).toBe('spring')
  })
  it('between seasons, the next to start; after the last, the last to end', () => {
    expect(currentSeason(seasons, '2026-08-15')).toBe('autumn')
    expect(currentSeason(seasons, '2027-06-01')).toBe('spring')
  })
  it('of two holding today, the one that started later; none without seasons', () => {
    expect(currentSeason([...seasons, season('festival', '2026-11-01', '2026-11-30')], '2026-11-10')).toBe('festival')
    expect(currentSeason([], '2026-12-06')).toBeNull()
  })
})

describe('a record\'s row (K6)', () => {
  const when = (ms: number) => `at ${ms}`

  it('names a performance by its show and when it starts, sorted by its start', () => {
    expect(recordRow('A Christmas Carol', 'prf_1', 100, when)).toEqual({ label: 'A Christmas Carol, at 100', sortBy: 100 })
  })
  it('names a performance by when alone where it has no title of its own on the report', () => {
    expect(recordRow(undefined, 'prf_1', 100, when)).toEqual({ label: 'at 100', sortBy: 100 })
  })
  it('names any other record by its title, else its id, sorted by name', () => {
    expect(recordRow('Main House', 'ven_1', undefined, when)).toEqual({ label: 'Main House', sortBy: 'main house' })
    expect(recordRow(undefined, 'ven_1', undefined, when)).toEqual({ label: 'ven_1', sortBy: 'ven_1' })
  })
})
