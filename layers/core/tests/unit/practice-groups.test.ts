// PM-S1: the practice list's cards sit under the live screen each opens, named as the live hub names it.
import { describe, expect, it } from 'vitest'
import { practiceGroups } from '../../app/utils/practice-groups'
import { screenFor } from '../../server/practice/screens'

const live = [
  { id: 'box-office.door', to: '/live/door', icon: 'i-lucide-scan-qr-code' },
  { id: 'payments.live-till', to: '/live/till' },
  { id: 'productions.live-report', to: '/live/show-report', match: '/live/show-report' },
]

describe('the live screen a scenario opens', () => {
  it('is the live entry covering its first route, named by the entry\'s catalogue key', () => {
    expect(screenFor(live, ['/live/door'])).toEqual({ to: '/live/door', label: 'box-office.navigation.door.label', icon: 'i-lucide-scan-qr-code' })
    expect(screenFor(live, ['/live/till/basket', '/live/door'])).toEqual({ to: '/live/till', label: 'payments.navigation.live-till.label' })
    expect(screenFor([{ id: 'x.y', to: '/live/x', label: 'x.own-label' }], ['/live/x'])).toEqual({ to: '/live/x', label: 'x.own-label' })
  })

  it('is none when no live entry covers it, or it names no route', () => {
    expect(screenFor(live, ['/live/festival'])).toBeNull()
    expect(screenFor(live, [])).toBeNull()
  })
})

describe('practiceGroups', () => {
  const door = { to: '/live/door', label: 'door' }
  const till = { to: '/live/till', label: 'till' }

  it('groups the cards by screen in the order they come, keeping each group\'s order', () => {
    const groups = practiceGroups([{ id: 'a', screen: till }, { id: 'b', screen: door }, { id: 'c', screen: till }])
    expect(groups.map(g => [g.screen?.label, g.scenarios.map(s => s.id)])).toEqual([['till', ['a', 'c']], ['door', ['b']]])
  })

  it('puts a card with no screen in a last group of its own', () => {
    const groups = practiceGroups([{ id: 'a', screen: null }, { id: 'b', screen: door }, { id: 'c' }])
    expect(groups.map(g => [g.screen, g.scenarios.map(s => s.id)])).toEqual([[door, ['b']], [null, ['a', 'c']]])
  })

  it('makes no group from no cards', () => {
    expect(practiceGroups([])).toEqual([])
  })
})
