// Areas (UI-42): several console entries drawn as the tabs of one sidebar entry. The sidebar shows
// the area once; the page shows its tabs. Pure, so both are tested without a browser.
import { describe, expect, it } from 'vitest'
import { areaLabelKey, areaTabs, areasOf, stoodInFor, type NavGroup, type NavItem } from '../../shared/navigation'
import { sidebarGroups } from '../../app/utils/sidebar'

const item = (id: string, order: number, extra: Partial<NavItem> = {}): NavItem => ({ id, label: `label:${id}`, to: `/console/${id.replace('.', '/')}`, icon: 'i-lucide-circle', order, ...extra })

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
    item('payments.sessions', 40, { area: 'payments.payments' }),
    item('finance.ledger', 50),
  ],
  setup: [],
})

const options = (path: string) => ({ t: (key: string) => key, path, onSelect: () => {} })

describe('areas in the sidebar (UI-42)', () => {
  it('draws an area once, where its order places it, leading to its first tab', () => {
    const [group] = sidebarGroups([money()], options('/console/finance/ledger'))
    expect(group!.children!.map(c => c.label)).toEqual(['label:promotions.promotions', 'label:area:payments', 'label:finance.ledger'])
    const area = group!.children![1]!
    expect(area.to).toBe('/console/payments/attention')
    expect(area.icon).toBe('i-lucide-wallet')
  })

  it('adds up the counts of an area\'s tabs, and marks the area current on any of them', () => {
    const [group] = sidebarGroups([money()], options('/console/payments/sessions'))
    const area = group!.children![1]!
    expect(area.badge).toBe(5)
    expect(area.active).toBe(true)
    expect(group!.defaultOpen).toBe(true)
  })

  it('marks the area current on a page below one of its tabs', () => {
    const [group] = sidebarGroups([money()], options('/console/payments/refunds/ref_1'))
    expect(group!.children![1]!.active).toBe(true)
  })

  it('makes a group whose only row is an area a plain link named for the area', () => {
    const reports: NavGroup = {
      id: 'reports', label: 'label:reports', icon: 'i-lucide-chart-column', setup: [],
      areas: [{ id: 'reports.reports', label: 'label:area:reports', icon: 'i-lucide-chart-column', order: 10 }],
      everyday: [item('reports.reports', 10, { area: 'reports.reports' }), item('reports.runs', 20, { area: 'reports.reports' })],
    }
    const [link] = sidebarGroups([reports], options('/console'))
    expect(link).toMatchObject({ label: 'label:area:reports', to: '/console/reports/reports', icon: 'i-lucide-chart-column' })
    expect(link!.children).toBeUndefined()
  })

  it('leaves a group with no areas exactly as it was', () => {
    const plain: NavGroup = { id: 'bar', label: 'label:bar', icon: 'i-lucide-wine', everyday: [item('bar.sell', 10), item('bar.sales', 15)], setup: [item('bar.checks', 40)] }
    const [group] = sidebarGroups([plain], options('/console'))
    expect(group!.children!.map(c => c.label)).toEqual(['label:bar.sell', 'label:bar.sales', 'label:bar.checks'])
  })
})

describe('an area\'s tabs on a page (UI-42)', () => {
  it('lists the tabs the viewer was given, in order, and names the open one', () => {
    const found = areaTabs([money()], '/console/payments/refunds')!
    expect(found.area.id).toBe('payments.payments')
    expect(found.tabs.map(t => t.id)).toEqual(['payments.attention', 'payments.refunds', 'payments.sessions'])
    expect(found.current).toBe('payments.refunds')
  })

  it('names the tab a page sits below, so a record keeps its tab marked', () => {
    expect(areaTabs([money()], '/console/payments/refunds/ref_1')!.current).toBe('payments.refunds')
  })

  it('says whether the page is a tab\'s own address, which is where the bar is drawn', () => {
    expect(areaTabs([money()], '/console/payments/refunds')!.onTab).toBe(true)
    expect(areaTabs([money()], '/console/payments/refunds/')!.onTab).toBe(true)
    expect(areaTabs([money()], '/console/payments/refunds/ref_1')!.onTab).toBe(false)
  })

  it('answers nothing for a page outside any area', () => {
    expect(areaTabs([money()], '/console/finance/ledger')).toBeUndefined()
    expect(areaTabs([money()], '/console')).toBeUndefined()
  })
})

describe('which areas a group carries (UI-42)', () => {
  const declared = [
    { id: 'payments.payments', module: 'payments', group: 'money', icon: 'i-lucide-wallet', order: 20 },
    { id: 'finance.books', module: 'finance', group: 'money', icon: 'i-lucide-book-open' },
    { id: 'reports.reports', module: 'reports', group: 'reports', icon: 'i-lucide-chart-column' },
  ]

  it('keeps only the areas of this group that one of its entries names', () => {
    const areas = areasOf('money', [{ area: 'payments.payments', order: 30 }, { order: 10 }], declared)
    expect(areas).toEqual([{ id: 'payments.payments', label: 'payments.navigation.areas.payments.label', icon: 'i-lucide-wallet', order: 20 }])
  })

  it('places an area with no order of its own at its first tab', () => {
    const [books] = areasOf('money', [{ area: 'finance.books', order: 60 }, { area: 'finance.books', order: 50 }], declared)
    expect(books!.order).toBe(50)
  })

  it('derives the label key as an entry\'s is derived', () => {
    expect(areaLabelKey('finance.books')).toBe('finance.navigation.areas.books.label')
  })
})

describe('an entry another entry stands in for (UI-45)', () => {
  const setUp = { id: 'box-office.performances', unlistedFor: 'core.productions' }

  it('is listed for someone who cannot open the other entry', () => {
    expect(stoodInFor([setUp, { id: 'box-office.orders' }])).toEqual([setUp, { id: 'box-office.orders' }])
  })

  it('is kept but not listed for someone who can', () => {
    expect(stoodInFor([setUp, { id: 'core.productions' }])).toEqual([{ ...setUp, unlisted: true }, { id: 'core.productions' }])
  })
})
