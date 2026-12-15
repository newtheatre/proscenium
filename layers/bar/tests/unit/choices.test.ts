// Choices: how a group and an option are described, and moving an option in a hand-listed group.
import { nextTick, ref, watch } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useBarChoiceOrder, useBarChoiceWords, type ChoiceGroup, type ChoiceOption, type ChoicesPage } from '../../app/composables/useBarChoices'

afterEach(() => vi.unstubAllGlobals())

const money = (minor: number) => `£${(minor / 100).toFixed(2)}`
const option = (key: string, over: Partial<ChoiceOption> = {}): ChoiceOption => ({ key, label: key, deltaMinor: 0, ageRestricted: false, optionId: null, ...over })
const group = (over: Partial<ChoiceGroup> = {}): ChoiceGroup => ({ id: 'spirit', name: 'Spirit', source: 'options', required: true, maxPicks: 1, defaultKey: 'gin', mixerPricing: null, mixerFixedMinor: null, active: true, options: [option('gin'), option('rum'), option('vodka')], ...over })
const page = (over: Partial<ChoicesPage> = {}): ChoicesPage => ({ groups: [], mixers: [], canAllergens: true, allergens: {}, allergensFromStock: [], canStock: false, stockItems: [], stockOf: {}, ...over })

describe('useBarChoiceWords', () => {
  it('describes a group: required or not, how many, the usual one and how a mixer is priced', () => {
    stubApp(null)
    const { describeGroup } = useBarChoiceWords(money, () => null)
    expect(describeGroup(group())).toBe('bar.screens.choices.required · bar.screens.choices.usual {"name":"gin"}')
    expect(describeGroup(group({ required: false, maxPicks: 2, defaultKey: null }))).toBe('bar.screens.choices.optional · bar.screens.choices.up-to {"count":2}')
    expect(describeGroup(group({ source: 'mixers', mixerPricing: 'fixed', mixerFixedMinor: 50, defaultKey: null }))).toBe('bar.screens.choices.required · bar.screens.choices.pricing-fixed {"amount":"£0.50"}')
    expect(describeGroup(group({ source: 'mixers', mixerPricing: 'included', defaultKey: null }))).toBe('bar.screens.choices.required · bar.screens.choices.pricing.included')
  })

  it('describes an option: what it adds, its age check and its label', () => {
    stubApp(null)
    const allergens = { o1: { contains: ['milk'], mayContain: ['soya'], checked: true }, o2: { contains: [], mayContain: [], checked: true } }
    const { describeOption } = useBarChoiceWords(money, () => page({ allergens, allergensFromStock: ['o2'] }))
    expect(describeOption(option('oat', { deltaMinor: 40, ageRestricted: true }))).toBe('bar.screens.choices.adds {"amount":"£0.40"} · bar.screens.products.age-restricted')
    expect(describeOption(option('semi', { optionId: 'o1' }))).toBe('bar.screens.product.contains: bar.allergen.milk · bar.screens.product.may-contain: bar.allergen.soya')
    expect(describeOption(option('oat', { optionId: 'o2' }))).toBe('bar.screens.product.none-listed · bar.screens.choices.allergens-from-stock')
    expect(describeOption(option('soy', { optionId: 'o3' }))).toBe('bar.screens.product.allergens-unchecked')
    expect(useBarChoiceWords(money, () => page({ canAllergens: false })).describeOption(option('soy', { optionId: 'o3' }))).toBe('')
  })
})

describe('useBarChoiceOrder', () => {
  function orderOf(fail = false) {
    const app = stubApp(null, { fail: () => (fail ? { reason: 'Gone' } : undefined) })
    vi.stubGlobal('watch', watch)
    vi.stubGlobal('handleKeyMove', (e: KeyboardEvent) => (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0))
    vi.stubGlobal('moveKeepingFocus', (_key: string, move: () => Promise<void>) => move())
    const g = ref(group())
    const refreshes = { count: 0 }
    const order = useBarChoiceOrder(() => g.value, async () => { refreshes.count++ })
    return { ...app, g, refreshes, order }
  }
  const keys = (o: ChoiceOption[]) => o.map(x => x.key)
  const key = (k: string) => ({ key: k, preventDefault: vi.fn() }) as unknown as KeyboardEvent

  it('moves an option at once and saves the order', async () => {
    const { order, calls, refreshes } = orderOf()
    await order.moveOption(0, 2)
    expect(keys(order.options.value)).toEqual(['rum', 'vodka', 'gin'])
    expect(calls[0]).toEqual({ path: '/api/bar/choices/spirit/order', options: { method: 'POST', body: { optionIds: ['rum', 'vodka', 'gin'] } } })
    expect(refreshes.count).toBe(1)
    await order.moveOption(0, 0)
    await order.moveOption(0, 3)
    await order.moveOption(-1, 0)
    expect(calls).toHaveLength(1)
  })

  it('moves by a drag of the right row, or by a handle\'s arrow keys', async () => {
    const { order, calls } = orderOf()
    order.onReorder({ id: 'vodka', from: 0, to: 1 })
    expect(calls).toHaveLength(0)
    order.onReorder({ id: 'gin', from: 0, to: 1 })
    expect(keys(order.options.value)).toEqual(['rum', 'gin', 'vodka'])
    const down = key('ArrowDown')
    await order.onHandleKey(down, order.options.value[0]!)
    expect(down.preventDefault).toHaveBeenCalled()
    expect(keys(order.options.value)).toEqual(['gin', 'rum', 'vodka'])
    expect(order.onHandleKey(key('a'), order.options.value[0]!)).toBeUndefined()
  })

  it('says why the order was not saved, and follows the group when it reloads', async () => {
    const { order, toasts, g } = orderOf(true)
    await order.moveOption(1, 0)
    expect(toasts[0]).toEqual({ title: 'Gone', color: 'error' })
    g.value = group({ options: [option('whisky')] })
    await nextTick()
    expect(keys(order.options.value)).toEqual(['whisky'])
  })
})
