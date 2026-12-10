// Pins (UI-49): a person's own sidebar rows drawn again at the top of the console's sidebar. The
// rules for which pins are drawn, in what order, and how a pin is added, moved and taken away.
import { describe, expect, it } from 'vitest'
import { drawnPins, movedPin, rowAt, sidebarRows, withPin, withoutPin } from '../../shared/navigation-pins'
import type { NavGroup, NavItem } from '../../shared/navigation'
import { pinnedItems, sidebarGroups } from '../../app/utils/sidebar'

const item = (id: string, order: number, extra: Partial<NavItem> = {}): NavItem => ({ id, label: `label:${id}`, to: `/console/${id.replace('.', '/')}`, icon: `icon:${id}`, order, ...extra })

const money = (): NavGroup => ({
  id: 'money',
  label: 'label:money',
  icon: 'i-lucide-pound-sterling',
  areas: [{ id: 'payments.payments', label: 'label:area:payments', icon: 'i-lucide-wallet', order: 20 }],
  everyday: [
    item('promotions.promotions', 10),
    item('payments.attention', 20, { area: 'payments.payments', count: 3 }),
    item('payments.refunds', 30, { area: 'payments.payments', count: 2 }),
    item('payments.refund', 31, { area: 'payments.payments', unlisted: true, match: '/console/payments/refunds/' }),
    item('finance.ledger', 50, { count: 4 }),
  ],
  setup: [],
})
const programme = (): NavGroup => ({
  id: 'programme', label: 'label:programme', icon: 'i-lucide-calendar', setup: [],
  everyday: [item('core.productions', 10, { count: 1 }), item('core.seasons', 20), item('core.merges', 30, { unlisted: true })],
})
const groups = () => [programme(), money()]
const options = (path: string) => ({ t: (key: string) => key, path, onSelect: () => {} })

describe('the rows a sidebar draws, which are what can be pinned', () => {
  it('folds an area\'s tabs into one row named by the area, and leaves out unlisted entries', () => {
    expect(sidebarRows(money()).map(r => r.id)).toEqual(['promotions.promotions', 'payments.payments', 'finance.ledger'])
    expect(sidebarRows(programme()).map(r => r.id)).toEqual(['core.productions', 'core.seasons'])
  })
})

describe('which pins are drawn (UI-49)', () => {
  it('draws the pins in the person\'s order, not the sidebar\'s', () => {
    expect(drawnPins(groups(), ['finance.ledger', 'core.productions', 'payments.payments'], 6)).toEqual(['finance.ledger', 'core.productions', 'payments.payments'])
  })

  it('leaves out a pin to a row the viewer cannot open now, an area\'s tab and an unlisted entry', () => {
    expect(drawnPins(groups(), ['bar.sell', 'payments.refunds', 'core.merges', 'core.seasons'], 6)).toEqual(['core.seasons'])
  })

  it('draws no more than the limit, and a pin named twice once', () => {
    expect(drawnPins(groups(), ['core.seasons', 'core.seasons', 'core.productions', 'finance.ledger'], 2)).toEqual(['core.seasons', 'core.productions'])
  })

  it('draws an area\'s tab as an entry again once its area is not declared', () => {
    const off = { ...money(), areas: [], everyday: money().everyday.map(e => ({ ...e, area: undefined })) }
    expect(drawnPins([off], ['payments.payments', 'payments.refunds'], 6)).toEqual(['payments.refunds'])
  })
})

describe('the row a page sits under, which its header offers to pin', () => {
  it('is the entry whose address covers the page', () => {
    expect(rowAt(groups(), '/console/core/productions')?.id).toBe('core.productions')
  })

  it('is the area on any of its tabs, and on a page below one', () => {
    expect(rowAt(groups(), '/console/payments/refunds')?.id).toBe('payments.payments')
    expect(rowAt(groups(), '/console/payments/refunds/ref_1')?.id).toBe('payments.payments')
  })

  it('is nothing on a page outside every row', () => {
    expect(rowAt(groups(), '/console')).toBeUndefined()
  })
})

describe('changing pins', () => {
  it('adds a pin at the end, and refuses one past the limit', () => {
    expect(withPin(['a', 'b'], 'c', 3)).toEqual(['a', 'b', 'c'])
    expect(withPin(['a', 'b', 'c'], 'd', 3)).toBeUndefined()
  })

  it('leaves the list alone when the pin is there already', () => {
    expect(withPin(['a', 'b'], 'a', 2)).toEqual(['a', 'b'])
  })

  it('takes a pin away', () => {
    expect(withoutPin(['a', 'b', 'c'], 'b')).toEqual(['a', 'c'])
  })

  it('moves a pin one place up or down, and not past either end', () => {
    expect(movedPin(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b'])
    expect(movedPin(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c'])
    expect(movedPin(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c'])
    expect(movedPin(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c'])
  })
})

describe('the pinned block in the sidebar', () => {
  it('draws each pin with its row\'s own label, icon, address and count', () => {
    const drawn = pinnedItems(groups(), ['finance.ledger', 'payments.payments', 'core.productions'], options('/console'))
    expect(drawn.map(i => [i.label, i.icon, i.to, i.badge])).toEqual([
      ['label:finance.ledger', 'icon:finance.ledger', '/console/finance/ledger', 4],
      ['label:area:payments', 'i-lucide-wallet', '/console/payments/attention', 5],
      ['label:core.productions', 'icon:core.productions', '/console/core/productions', 1],
    ])
  })

  it('marks a pinned row current where its row in the group is', () => {
    const [pin] = pinnedItems(groups(), ['payments.payments'], options('/console/payments/refunds/ref_1'))
    expect(pin!.active).toBe(true)
  })

  it('draws nothing for a pin with no row, and leaves the groups as they were', () => {
    expect(pinnedItems(groups(), ['bar.sell'], options('/console'))).toEqual([])
    const [group] = sidebarGroups([programme()], options('/console'))
    expect(group!.children!.map(c => c.label)).toEqual(['label:core.productions', 'label:core.seasons'])
  })
})
