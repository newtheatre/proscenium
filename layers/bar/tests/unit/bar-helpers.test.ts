// The bar's small shared helpers: filters and report days kept in the address, a free sale, checking a
// set-up form, and stock amounts as people say them.
import { computed } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { ALL_VALUES, useAddressFilter } from '../../app/composables/useAddressFilter'
import { useBarFreeSale } from '../../app/composables/useBarFreeSale'
import { useReportDays } from '../../app/composables/useReportDays'
import { useStockAmounts } from '../../app/composables/useStockAmounts'
import { bodyErrors } from '../../app/utils/bar-form'

afterEach(() => vi.unstubAllGlobals())

function stubRoute(query: Record<string, string | undefined>) {
  const replaced: Record<string, unknown>[] = []
  vi.stubGlobal('useRoute', () => ({ query }))
  vi.stubGlobal('useRouter', () => ({ replace: (to: { query: Record<string, unknown> }) => { replaced.push(to.query) } }))
  return replaced
}

describe('useAddressFilter', () => {
  it('reads a filter from the address, and writes it back, leaving out "all"', () => {
    stubApp(null)
    const replaced = stubRoute({ outlet: 'bar', q: 'gin' })
    const filter = useAddressFilter()
    const outlet = filter('outlet')
    expect(outlet.value).toBe('bar')
    expect(filter('outcome').value).toBe(ALL_VALUES)
    outlet.value = 'kiosk'
    outlet.value = ALL_VALUES
    expect(replaced).toEqual([{ outlet: 'kiosk', q: 'gin' }, { outlet: undefined, q: 'gin' }])
  })
})

describe('useReportDays', () => {
  it('shows the days chosen, else the server\'s default, and keeps a whole range only', () => {
    stubApp(null)
    const replaced = stubRoute({ from: '2026-12-01', to: '' })
    const answer = { from: '2026-11-01', to: '2026-11-30' }
    const { chosen, range } = useReportDays(() => answer)
    expect(chosen('to')).toBeUndefined()
    expect(range.value).toEqual({ start: '2026-12-01', end: '2026-11-30' })
    range.value = { start: '2026-12-01', end: '' }
    range.value = { start: '2026-12-01', end: '2026-12-05' }
    expect(replaced).toEqual([{ from: '2026-12-01', to: '2026-12-05' }])
    stubRoute({})
    expect(useReportDays(() => null).range.value).toEqual({ start: '', end: '' })
  })
})

describe('useBarFreeSale', () => {
  it('completes a basket with nothing to pay, once, by its key', async () => {
    const app = stubApp(null)
    const done = vi.fn()
    const sale = useBarFreeSale(done)
    await sale.complete({ clientKey: 'k1', lines: [] })
    expect(app.calls[0]).toEqual({ path: '/api/bar/sales/free', options: { method: 'POST', body: { clientKey: 'k1', lines: [] }, headers: { 'idempotency-key': 'k1' } } })
    expect(done).toHaveBeenCalledOnce()
    expect(sale.completing.value).toBe(false)
  })

  it('keeps the basket and says why when it is refused', async () => {
    stubApp(null, { fail: () => ({ reason: 'Closed' }) })
    const done = vi.fn()
    const sale = useBarFreeSale(done)
    await sale.complete({ clientKey: 'k2' })
    expect(sale.problem.value?.reason).toBe('Closed')
    expect(done).not.toHaveBeenCalled()
  })
})

describe('bodyErrors', () => {
  it('gives one problem a field, by its path, worded from the catalogue', () => {
    vi.stubGlobal('phrase', (text: string) => (text.startsWith('bar.') ? `phrased ${text}` : undefined))
    const schema = z.object({ name: z.string().min(1, 'bar.name-needed'), sizes: z.array(z.object({ name: z.string().min(2, 'too short').max(1, 'too long') })) })
    expect(bodyErrors(schema, { name: 'Ale', sizes: [] })).toEqual([])
    expect(bodyErrors(schema, { name: '', sizes: [{ name: 'xyz' }] })).toEqual([
      { name: 'name', message: 'phrased bar.name-needed' },
      { name: 'sizes.0.name', message: 'too long' },
    ])
  })
})

describe('useStockAmounts', () => {
  it('says an amount in the unit people count in, with the base units as fine print', () => {
    stubApp(null)
    vi.stubGlobal('useDates', () => ({ language: computed(() => 'en-GB') }))
    const s = useStockAmounts()
    const gin = { baseUnit: 'ml' as const, countUnitSize: 700, packSize: 6, packName: 'case' }
    const keg = { baseUnit: 'ml' as const, countUnitSize: 50000, packSize: 50000, packName: 'keg' }
    const cans = { baseUnit: 'each' as const, countUnitSize: 1, packSize: 24, packName: 'box' }
    expect(s.number(1234.567)).toBe('1,234.57')
    expect(s.base(gin, 1050)).toBe('1,050 bar.screens.stock.units.ml')
    expect(s.amount(cans, 48)).toBe('48 bar.screens.stock.units.each')
    expect(s.amount(gin, 1050)).toBe('bar.screens.stock.counted {"count":"1.5 bar.screens.stock.count-units.bottle {\\"count\\":1.5}","base":"1,050 bar.screens.stock.units.ml"}')
    expect(s.amount(keg, 568)).toBe('568 bar.screens.stock.units.ml')
    expect(s.counted(keg, 2)).toBe('2 kegs')
    expect(s.counted(keg, 1)).toBe('1 keg')
    expect(s.countWord({ baseUnit: 'ml', countUnitSize: 568 }, 2)).toBe('bar.screens.stock.count-units.pint {"count":2}')
    expect(s.countWord({ baseUnit: 'g', countUnitSize: 250 }, 2)).toBe('bar.screens.stock.count-units.of-size {"count":2,"size":"250","unit":"bar.screens.stock.units.g"}')
    expect(s.countWord({ baseUnit: 'each', countUnitSize: 6, packSize: 6, packName: 'box' }, 2)).toBe('boxes')
    expect(s.countWord({ baseUnit: 'each', countUnitSize: 6, packSize: 6, packName: 'battery' }, 2)).toBe('batteries')
    expect(s.unitLabel('g')).toBe('bar.screens.stock.units.g')
  })

  it('offers the units an amount may be typed in, the count unit first', () => {
    stubApp(null)
    vi.stubGlobal('useDates', () => ({ language: computed(() => 'en-GB') }))
    const s = useStockAmounts()
    expect(s.entryUnits({ baseUnit: 'ml', countUnitSize: 700, packSize: 4200, packName: 'case' }).map(u => [u.value, u.size])).toEqual([['count', 700], ['pack', 4200], ['base', 1]])
    expect(s.entryUnits({ baseUnit: 'each', countUnitSize: 1, packSize: 24, packName: 'box' }).map(u => [u.value, u.label])).toEqual([['base', 'bar.screens.stock.units.each'], ['pack', 'boxes']])
  })
})
