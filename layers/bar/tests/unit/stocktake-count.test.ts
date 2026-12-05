// Counting a stocktake: what is typed in base units and in words, and each line saved a moment after it
// is typed.
import { computed, nextTick, ref, watch } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useBarStocktakeCount, type StocktakeLine } from '../../app/composables/useBarStocktakeCount'
import { useStockAmounts } from '../../app/composables/useStockAmounts'

let unmount: (() => void) | undefined
beforeEach(() => {
  vi.useFakeTimers()
  stubApp(null)
  vi.stubGlobal('watch', watch)
  vi.stubGlobal('onBeforeUnmount', (run: () => void) => { unmount = run })
  vi.stubGlobal('useDates', () => ({ language: computed(() => 'en-GB') }))
  vi.stubGlobal('useStockAmounts', useStockAmounts)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const line = (over: Partial<StocktakeLine>): StocktakeLine => ({ id: 'gin', stockItemId: 'gin', name: 'Gin', baseUnit: 'ml', countUnitSize: 700, packSize: 6, packName: 'case', weighable: false, fullWeightG: null, emptyWeightG: null, counted: null, expected: 1400, level: 1400, varianceValueMinor: null, reasonTermId: null, ...over })

function countOf(lines: StocktakeLine[], fail = false) {
  const sent: unknown[][] = []
  const counting = ref(true)
  const loaded = ref(lines)
  const count = useBarStocktakeCount({
    lines: () => loaded.value,
    counting: () => counting.value,
    send: async (changes) => {
      sent.push(changes)
      if (fail) throw new Error('refused')
    },
  })
  return { count, sent, counting, loaded }
}

describe('useBarStocktakeCount', () => {
  it('starts from what was counted, and works out a weighed open one', () => {
    const vodka = line({ id: 'vodka', weighable: true, fullWeightG: 1200, emptyWeightG: 500, counted: 1400 })
    const { count } = countOf([line({}), vodka, line({ id: 'rum', weighable: true })])
    expect(count.entries.value.vodka).toEqual({ count: 2, weighed: null })
    expect(count.counted.value).toBe(1)
    count.entries.value.gin = { count: 1.5, weighed: null }
    expect(count.workedText(line({}))).toContain('"base":"1,050 bar.screens.stock.units.ml"')
    count.entries.value.vodka = { count: 2, weighed: 850 }
    expect(count.workedText(vodka)).toContain('bar.screens.stocktakes.worked {"full":"2","open":"350 bar.screens.stock.units.ml"')
    count.entries.value.rum = { count: null, weighed: 100 }
    expect(count.workedText(line({ id: 'rum', weighable: true }))).toContain('"open":"0 bar.screens.stock.units.ml"')
    expect(count.workedText(line({ id: 'none' }))).toBe('')
    count.entries.value.gin = { count: null, weighed: null }
    expect(count.workedText(line({}))).toBe('')
  })

  it('saves a line a moment after it is typed, and only what changed', async () => {
    const { count, sent } = countOf([line({}), line({ id: 'vodka', weighable: true, fullWeightG: 1200, emptyWeightG: 500 })])
    count.entries.value.gin = { count: 2, weighed: null }
    count.entries.value.vodka = { count: 1, weighed: 850.4 }
    await nextTick()
    expect(count.saving.value).toBe(0)
    await vi.advanceTimersByTimeAsync(800)
    expect(sent).toEqual([[{ lineId: 'gin', counted: 1400 }], [{ lineId: 'vodka', weighedG: 850, fullUnits: 1 }]])
    await count.flushAll()
    expect(sent).toHaveLength(2)
  })

  it('sends everything waiting at once, and nothing after the count is submitted', async () => {
    const { count, sent, counting } = countOf([line({}), line({ id: 'rum' })])
    count.entries.value.gin = { count: null, weighed: null }
    count.entries.value.rum = { count: 3, weighed: null }
    await nextTick()
    await count.flushAll()
    expect(sent).toEqual([[{ lineId: 'rum', counted: 2100 }]])
    counting.value = false
    count.entries.value.gin = { count: 1, weighed: null }
    await count.flushAll()
    expect(sent).toHaveLength(1)
  })

  it('drops a line being taken out, and sends what was waiting on leaving', async () => {
    const { count, sent } = countOf([line({}), line({ id: 'rum' })])
    count.entries.value.gin = { count: 1, weighed: null }
    await nextTick()
    count.hold('gin')
    count.markSaved('gin')
    await vi.advanceTimersByTimeAsync(800)
    expect(sent).toEqual([])
    count.entries.value.rum = { count: 1, weighed: null }
    await nextTick()
    unmount?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(sent).toEqual([[{ lineId: 'rum', counted: 700 }]])
  })

  it('keeps a line waiting when its save is refused, and reloads afresh', async () => {
    const { count, sent, loaded } = countOf([line({})], true)
    count.entries.value.gin = { count: 1, weighed: null }
    await nextTick()
    await vi.advanceTimersByTimeAsync(800)
    await expect(count.flushAll()).rejects.toThrow('refused')
    expect(sent).toHaveLength(2)
    expect(count.saving.value).toBe(0)
    loaded.value = [line({ counted: 2100 })]
    await nextTick()
    expect(count.entries.value.gin).toEqual({ count: 3, weighed: null })
  })
})
