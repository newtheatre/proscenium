// The Requests queue in three groups by how soon each request lapses (SP-25): within the notice, this week, later.
import { describe, expect, it } from 'vitest'
import { byUrgency } from '../../app/utils/requests'

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const at = (date: string) => Date.parse(`${date}T10:00:00Z`)
const row = (id: string, date: string, urgent = false) => ({ id, startsAt: at(date), urgent })

describe('byUrgency', () => {
  it('puts urgent requests first, then the rest of the week, then later, keeping each group soonest first', () => {
    const rows = [row('a', '2027-03-02', true), row('b', '2027-03-04'), row('d', '2027-03-07'), row('c', '2027-03-08'), row('e', '2027-04-01')]
    expect(byUrgency(rows, day, '2027-03-08').map(g => [g.id, g.rows.map(r => r.id)])).toEqual([
      ['notice', ['a']],
      ['week', ['b', 'd']],
      ['later', ['c', 'e']],
    ])
  })

  it('leaves out a group with nothing in it', () => {
    expect(byUrgency([row('a', '2027-04-01')], day, '2027-03-08').map(g => g.id)).toEqual(['later'])
    expect(byUrgency([], day, '2027-03-08')).toEqual([])
  })

  it('keeps an urgent request in the first group even when it starts after the week ends', () => {
    expect(byUrgency([row('a', '2027-03-09', true)], day, '2027-03-08').map(g => g.id)).toEqual(['notice'])
  })
})
