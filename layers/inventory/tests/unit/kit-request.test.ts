// Request kit's panel (S13): a basket's alike items read as one line, and the send goes as one body.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import type { CatalogueItem } from '../../shared/borrowing'
import { useKitRequest } from '../../app/composables/useKitRequest'

afterEach(() => vi.unstubAllGlobals())

const item = (id: string, over: Partial<CatalogueItem> = {}) => ({ id, tag: id.toUpperCase(), name: 'Lamp', category: 'Lighting', departmentId: 'tech', department: 'Technical', tracking: 'individual', available: 1, ...over }) as CatalogueItem

function setUp(fail = false) {
  const app = stubApp(null, { reply: () => ({ loanIds: ['l1', 'l2'] }), fail: () => fail ? { reason: 'Not free then.' } : undefined })
  const lines = ref([{ item: item('a'), quantity: 1 }, { item: item('b'), quantity: 1 }, { item: item('c', { name: 'Gown', department: 'Costume', departmentId: 'cos', tracking: 'counted' }), quantity: 3 }])
  const dates = ref({ start: '2027-10-01', end: '2027-10-03' })
  const cleared = { count: 0 }
  const went: string[] = []
  vi.stubGlobal('useKitBasket', () => ({
    dates, lines, departments: ref(['Technical', 'Costume']),
    remove: (id: string) => { lines.value = lines.value.filter(l => l.item.id !== id) },
    clear: () => { cleared.count++; lines.value = [] },
  }))
  vi.stubGlobal('needs', (values: Record<string, unknown>) => Object.entries(values).filter(([, v]) => !v).map(([name]) => ({ name })))
  vi.stubGlobal('navigateTo', async (to: string) => { went.push(to) })
  return { app, lines, cleared, went, request: useKitRequest() }
}

describe('useKitRequest', () => {
  it('shows alike items as one line and takes the whole line off', () => {
    const { request, lines } = setUp()
    expect(request.shown.value.map(r => [r.first.item.id, r.lines.length])).toEqual([['a', 2], ['c', 1]])
    request.removeAll(request.shown.value[0]!)
    expect(lines.value.map(l => l.item.id)).toEqual(['c'])
  })

  it('asks for what it is for before sending', () => {
    const { request } = setUp()
    expect(request.validate()).toEqual([{ name: 'purpose' }])
    request.purpose.value = 'Society ball'
    expect(request.validate()).toEqual([])
  })

  it('sends one body, empties the basket and goes to My loans', async () => {
    const { app, cleared, went, request } = setUp()
    request.purpose.value = 'Society ball'
    expect(await request.send()).toBe(true)
    expect(app.calls[0]).toEqual({ path: '/api/inventory/requests', options: { method: 'POST', body: {
      startsOn: '2027-10-01', dueBackOn: '2027-10-03', purpose: 'Society ball', lines: [{ itemId: 'a', quantity: 1 }, { itemId: 'b', quantity: 1 }, { itemId: 'c', quantity: 3 }],
    } } })
    expect([cleared.count, went, app.toasts[0]?.title, request.purpose.value]).toEqual([1, ['/members/kit/loans'], 'inventory.borrow.sent {"count":2}', ''])
  })

  it('keeps the basket and says why when refused', async () => {
    const { cleared, went, request } = setUp(true)
    expect(await request.send()).toBe(false)
    expect([cleared.count, went, request.refusal.value?.reason]).toEqual([0, [], 'Not free then.'])
  })
})
