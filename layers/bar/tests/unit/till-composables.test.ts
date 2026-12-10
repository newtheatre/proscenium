// The bar till's menu, view, allergens, choices, basket, sale and refusals, with Nuxt's auto-imports
// stood in for.
import { nextTick, ref, watch } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { deviceKept } from '../../../core/app/utils/device-kept'
import type { Group, Item, Menu, Option } from '../../app/composables/useBarTillCatalogue'
import { useBarTillAllergens } from '../../app/composables/useBarTillAllergens'
import { useBarTillBasket, useBarTillKeep, type Refused } from '../../app/composables/useBarTillBasket'
import { useBarTillCatalogue } from '../../app/composables/useBarTillCatalogue'
import { SHORT, useBarTillChoice } from '../../app/composables/useBarTillChoice'
import { useBarTillRefusal } from '../../app/composables/useBarTillRefusal'
import { useBarTillSale, type Receipt } from '../../app/composables/useBarTillSale'
import { useBarTillView } from '../../app/composables/useBarTillView'

const clear = { contains: [], mayContain: [], checked: true }
const ale: Item = { variantId: 'ale-pint', productId: 'ale', product: 'Ale', variant: 'Pint', ageRestricted: true, amountMinor: 450, allergens: { contains: ['gluten'], mayContain: [], checked: true } }
const aleHalf: Item = { ...ale, variantId: 'ale-half', variant: 'Half', amountMinor: 250 }
const cola: Item = { variantId: 'cola', productId: 'cola', product: 'Cola', variant: 'Each', ageRestricted: false, amountMinor: 200, allergens: clear }
const gin: Item = { variantId: 'gin', productId: 'gin', product: 'Gin', variant: 'Single', ageRestricted: true, amountMinor: 400, groupIds: ['mixer', 'garnish'], allergens: { ...clear, dependsOnChoice: true } }
const crisps: Item = { variantId: 'crisps', productId: 'crisps', product: 'Crisps', variant: 'Each', ageRestricted: false, amountMinor: 150 }
const tonic: Option = { key: 'tonic', label: 'Tonic', deltaMinor: 0, ageRestricted: false, allergens: clear }
const lemonade: Option = { key: 'lemonade', label: 'Lemonade', deltaMinor: 50, ageRestricted: false, allergens: { contains: [], mayContain: ['sulphites'], checked: true } }
const shot: Option = { key: 'shot', label: 'Extra shot', deltaMinor: 300, ageRestricted: true }
const mixer: Group = { id: 'mixer', name: 'Mixer', source: 'mixers', required: true, maxPicks: 1, defaultKey: 'tonic', options: [tonic, lemonade, shot] }
const garnishes = ['Lime', 'Lemon', 'Mint', 'Orange', 'Cucumber', 'Berries', 'Basil', 'Pepper'].map(label => ({ key: label.toLowerCase(), label, deltaMinor: 0, ageRestricted: false, allergens: clear }))
const garnish: Group = { id: 'garnish', name: 'Garnish', source: 'options', required: false, maxPicks: 2, defaultKey: null, options: garnishes }

function menuOf(over: Partial<Menu> = {}): Menu {
  return {
    outletId: 'bar',
    outlet: 'Bar',
    priceListId: 'standard',
    priceList: 'Standard',
    categories: [
      { id: 'drinks', name: 'Drinks', colour: '#f00', items: [ale, aleHalf, cola] },
      { id: 'spirits', name: 'Spirits', colour: null, parentId: 'drinks', items: [gin] },
      { id: 'snacks', name: 'Snacks', colour: '#0f0', items: [crisps] },
    ],
    groups: [mixer, garnish],
    favourites: ['cola', 'gone'],
    ageCheck: { enabled: true, challengeAge: 25, description: true, idTypes: ['passport'], refusalScope: true },
    ...over,
  }
}

function stubTill() {
  const app = stubApp(null)
  vi.stubGlobal('watch', watch)
  vi.stubGlobal('deviceKept', deviceKept)
  const stored = new Map<string, string>()
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) })
  return { ...app, stored }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('useBarTillCatalogue', () => {
  beforeEach(() => stubTill())

  it('makes a tile a product, under its category or as a favourite', () => {
    const c = useBarTillCatalogue(ref(menuOf()))
    const [drinks, spirits, snacks] = c.cats.value
    expect(c.tiles(drinks!).map(t => [t.name, t.items.length, t.fromMinor, t.ageRestricted])).toEqual([['Ale', 2, 250, true], ['Cola', 1, 200, false]])
    expect(c.colourOf(spirits!)).toBe('#f00')
    expect(c.tops.value.map(t => t.id)).toEqual(['drinks', 'snacks'])
    expect(c.productsIn(drinks!)).toBe(3)
    expect(c.sectionsOf(drinks!, true).map(s => s.heading)).toEqual(['Drinks', 'Drinks › Spirits'])
    expect(c.sectionsOf(snacks!, false).map(s => s.heading)).toEqual([null])
    expect(c.tiles(spirits!)[0]?.choices).toBe(true)
    expect(c.favourites.value.map(t => [t.key, t.name])).toEqual([['favourite:cola', 'Cola']])
    expect(c.itemsById().get('gin')).toEqual(gin)
  })

  it('prices and names a size with what is picked on it', () => {
    const c = useBarTillCatalogue(ref(menuOf()))
    const picks = [{ groupId: 'mixer', key: 'shot' }, { groupId: 'garnish', key: 'lime' }]
    expect(c.unitOf(gin, picks)).toBe(700)
    expect(c.keyOf(gin, picks)).toBe('gin|garnish:lime|mixer:shot')
    expect(c.label(cola)).toBe('Cola')
    expect(c.label(ale)).toBe('Ale, Pint')
    expect(c.detailOf({ item: gin, picks })).toBe('Single · Extra shot · Lime')
    expect(c.entryOf(cola, [{ groupId: 'mixer', key: 'shot' }], 1).restricted).toBe(true)
    expect(c.groupsOf(cola)).toEqual([])
  })

  it('has nothing while no menu is loaded', () => {
    const c = useBarTillCatalogue(ref(null))
    expect(c.tops.value).toEqual([])
    expect(c.favourites.value).toEqual([])
  })
})

describe('useBarTillView', () => {
  beforeEach(() => stubTill())

  function viewOf(over: Partial<Menu> = {}) {
    const menu = ref<Menu | null>(menuOf(over))
    const catalogue = useBarTillCatalogue(menu)
    return { menu, catalogue, view: useBarTillView(menu, catalogue) }
  }

  it('shows every category, one category, or the favourites, with chips', async () => {
    const { menu, view } = viewOf()
    expect(view.layout.value).toBe('chips')
    expect(view.sections.value.map(s => s.heading)).toEqual(['Drinks', 'Drinks › Spirits', 'Snacks'])
    view.category.value = 'snacks'
    expect(view.sections.value.map(s => s.id)).toEqual(['snacks'])
    menu.value = menuOf()
    await nextTick()
    expect(view.category.value).toBe('favourites')
    expect(view.sections.value[0]?.heading).toBe('bar.desk.favourites')
    menu.value = menuOf({ favourites: [] })
    await nextTick()
    expect(view.category.value).toBe('all')
  })

  it('opens on the first category in the side list', () => {
    const { view } = viewOf({ tillLayout: 'rail' })
    expect(view.current.value?.id).toBe('drinks')
  })

  it('searches every product, its sizes and what can be picked on it', () => {
    const { view } = viewOf()
    view.query.value = ' tonic '
    expect(view.sections.value).toEqual([expect.objectContaining({ id: 'search', heading: 'bar.desk.search.results {"count":1}' })])
    expect(view.folders.value).toEqual([])
    view.query.value = 'nothing like it'
    expect(view.sections.value).toEqual([])
  })

  it('opens folders and a folder inside one', () => {
    const { view } = viewOf({ tillLayout: 'folders' })
    expect(view.sections.value.map(s => s.id)).toEqual(['favourites'])
    expect(view.folders.value.map(f => [f.id, f.count])).toEqual([['drinks', 3], ['snacks', 1]])
    view.folders.value[0]!.open()
    expect(view.sections.value.map(s => s.tiles.length)).toEqual([2])
    expect(view.folders.value.map(f => [f.id, f.count])).toEqual([['spirits', 1]])
    view.folders.value[0]!.open()
    expect(view.path.value).toEqual(['drinks', 'spirits'])
    expect(view.sections.value.map(s => s.id)).toEqual(['spirits'])
    expect(view.folders.value).toEqual([])
    view.path.value = ['snacks']
    expect(view.sections.value.map(s => s.id)).toEqual(['snacks'])
  })

  it('shows an empty folder as nothing', () => {
    const { view } = viewOf({ tillLayout: 'folders', categories: [{ id: 'drinks', name: 'Drinks', colour: null, items: [] }, { id: 'spirits', name: 'Spirits', colour: null, parentId: 'drinks', items: [gin] }] })
    view.path.value = ['drinks']
    expect(view.sections.value).toEqual([])
  })
})

describe('useBarTillAllergens', () => {
  beforeEach(() => stubTill())

  function allergensOf(over: Partial<Menu> = {}) {
    const menu = ref<Menu | null>(menuOf(over))
    const catalogue = useBarTillCatalogue(menu)
    const view = useBarTillView(menu, catalogue)
    const refused = ref<unknown>(null)
    const tileNamed = (name: string) => catalogue.cats.value.flatMap(c => catalogue.tiles(c)).find(t => t.name === name)!
    const avoid = ref<string[]>([])
    return { view, refused, tileNamed, allergens: { ...useBarTillAllergens(catalogue, view, { avoid, refused }), avoid } }
  }

  it('marks a tile by the worst of its sizes against what is avoided', () => {
    const { allergens, tileNamed } = allergensOf()
    expect(allergens.hasAllergens.value).toBe(true)
    expect(allergens.mark(tileNamed('Ale'))).toBeNull()
    allergens.avoid.value = ['gluten', 'sulphites']
    expect(allergens.mark(tileNamed('Ale'))).toEqual({ tone: 'error', text: 'bar.desk.allergens.contains {"names":"bar.allergen.gluten"}', icon: 'i-lucide-octagon-alert' })
    expect(allergens.mark(tileNamed('Cola'))).toBeNull()
    expect(allergens.mark(tileNamed('Crisps'))).toEqual({ tone: 'warning', text: 'bar.desk.allergens.tile-not-checked', icon: 'i-lucide-circle-help' })
    expect(allergens.mark(tileNamed('Gin'))).toEqual({ tone: 'warning', text: 'bar.desk.allergens.tile-depends', icon: 'i-lucide-triangle-alert' })
  })

  it('warns of an option and picks only what fits', () => {
    const { allergens, refused } = allergensOf()
    expect(allergens.warns(lemonade)).toBeNull()
    expect(allergens.fits(shot)).toBe(true)
    allergens.avoid.value = ['sulphites']
    expect(allergens.warns(lemonade)).toEqual({ tone: 'warning', text: 'bar.desk.allergens.may-contain {"names":"bar.allergen.sulphites"}' })
    expect(allergens.warns({ ...lemonade, allergens: { contains: ['sulphites'], mayContain: [], checked: true } })?.tone).toBe('error')
    expect(allergens.warns(shot)).toEqual({ tone: 'warning', text: 'bar.desk.allergens.tile-not-checked' })
    expect(allergens.warns(tonic)).toBeNull()
    expect(allergens.fits(lemonade)).toBe(false)
    expect(allergens.fits(tonic)).toBe(true)
    allergens.avoid.value = []
    refused.value = { at: 1, reason: 'No ID' }
    expect(allergens.fits(shot)).toBe(false)
  })

  it('lists the matrix rows in view, with what the squares cannot say', () => {
    const { allergens, view } = allergensOf()
    const notes = () => allergens.allergenSections.value.map(s => [s.heading, s.rows.map(r => r.note?.text ?? null)])
    expect(notes()).toEqual([['Drinks', [null, null]], ['Drinks › Spirits', ['bar.desk.allergens.depends']], ['Snacks', [null]]])
    allergens.avoid.value = ['gluten']
    expect(notes()[0]).toEqual(['Drinks', ['bar.desk.allergens.contains {"names":"bar.allergen.gluten"}', 'bar.desk.allergens.none-of-these']])
    view.category.value = 'spirits'
    view.category.value = 'drinks'
    expect(allergens.allergenSections.value.map(s => s.key)).toEqual(['drinks', 'spirits'])
  })

  it('judges the rows in a folder, and a product checked in some sizes only', () => {
    const half = { ...aleHalf, allergens: undefined }
    const { allergens, view } = allergensOf({ tillLayout: 'folders', categories: [{ id: 'drinks', name: 'Drinks', colour: null, items: [ale, half] }, { id: 'spirits', name: 'Spirits', colour: null, parentId: 'drinks', items: [gin] }] })
    view.path.value = ['drinks']
    expect(allergens.allergenSections.value[0]?.rows[0]?.note).toEqual({ tone: 'neutral', text: 'bar.desk.allergens.not-checked' })
    allergens.avoid.value = ['milk']
    expect(allergens.allergenSections.value[0]?.rows[0]?.note).toEqual({ tone: 'neutral', text: 'bar.desk.allergens.not-checked', short: 'bar.desk.allergens.tile-not-checked' })
    view.path.value = ['drinks', 'spirits']
    expect(allergens.allergenSections.value.map(s => s.key)).toEqual(['spirits'])
    expect(allergens.allergenSections.value[0]?.rows[0]?.note).toEqual({ tone: 'warning', text: 'bar.desk.allergens.depends', short: 'bar.desk.allergens.tile-depends' })
  })

  it('says what may be in a product, and nothing when nothing is', () => {
    const may = { ...cola, allergens: { contains: [], mayContain: ['milk'], checked: true } }
    const { allergens } = allergensOf({ categories: [{ id: 'drinks', name: 'Drinks', colour: null, items: [may] }] })
    expect(allergens.allergenSections.value[0]?.rows[0]?.note).toBeNull()
    allergens.avoid.value = ['milk']
    expect(allergens.allergenSections.value[0]?.rows[0]?.note?.tone).toBe('warning')
    allergens.avoid.value = ['eggs']
    expect(allergens.allergenSections.value[0]?.rows[0]?.note?.tone).toBe('success')
  })
})

describe('useBarTillChoice', () => {
  beforeEach(() => stubTill())

  function choiceOf(fits: (o: Option) => boolean = () => true, refused = false) {
    const catalogue = useBarTillCatalogue(ref(menuOf()))
    const tile = ref(catalogue.tiles(catalogue.cats.value[1]!)[0]!)
    return { tile, choice: useBarTillChoice(tile, { groupsOf: catalogue.groupsOf, fits, refused: () => refused }) }
  }

  it('starts on the usual choice, or the first that fits', () => {
    expect(choiceOf().choice.choosing.value?.picks).toEqual([{ groupId: 'mixer', key: 'tonic' }])
    expect(choiceOf(o => o.key !== 'tonic').choice.choosing.value?.picks).toEqual([{ groupId: 'mixer', key: 'lemonade' }])
    expect(choiceOf(() => false).choice.choosing.value?.picks).toEqual([])
  })

  it('says why the usual choice was left out', () => {
    expect(choiceOf().choice.choiceHelp(gin)).toBe('bar.desk.choices.help')
    expect(choiceOf(o => o.key !== 'tonic').choice.choiceHelp(gin)).toBe('bar.desk.choices.help-avoided')
    const refusedShot = { ...gin, groupIds: ['shots'] }
    const catalogue = useBarTillCatalogue(ref(menuOf({ groups: [{ ...mixer, id: 'shots', defaultKey: 'shot' }] })))
    const choice = useBarTillChoice(ref(null), { groupsOf: catalogue.groupsOf, fits: o => !o.ageRestricted, refused: () => true })
    expect(choice.choosing.value).toBeNull()
    expect(choice.choiceHelp(refusedShot)).toBe('bar.desk.choices.help-refused')
  })

  it('picks one of a required group, and up to the most of another', () => {
    const { choice } = choiceOf()
    choice.toggle(mixer, tonic)
    expect(choice.isPicked(mixer, tonic)).toBe(true)
    choice.toggle(mixer, lemonade)
    expect(choice.choosing.value?.picks).toEqual([{ groupId: 'mixer', key: 'lemonade' }])
    const [lime, lemon, mint] = garnishes
    choice.toggle(garnish, lime!)
    choice.toggle(garnish, lemon!)
    choice.toggle(garnish, mint!)
    expect(choice.choosing.value?.picks.filter(p => p.groupId === 'garnish').map(p => p.key)).toEqual(['lime', 'lemon'])
    choice.toggle(garnish, lime!)
    expect(choice.isPicked(garnish, lime!)).toBe(false)
    expect(choice.missing.value).toBe(false)
    choice.choosing.value!.picks = []
    expect(choice.missing.value).toBe(true)
  })

  it('shows a long group shortly, with what is picked, until More or a search', () => {
    const { choice } = choiceOf()
    expect(choice.shownOptions(mixer)).toHaveLength(3)
    choice.toggle(garnish, garnishes[7]!)
    const short = choice.shownOptions(garnish)
    expect(short).toHaveLength(SHORT - 1)
    expect(short[0]?.key).toBe('pepper')
    choice.choosing.value!.open.garnish = true
    expect(choice.shownOptions(garnish)).toHaveLength(8)
    choice.choosing.value!.search.garnish = ' LEM '
    expect(choice.shownOptions(garnish).map(o => o.key)).toEqual(['lemon'])
  })

  it('keeps the picks a new size still offers', () => {
    const { choice } = choiceOf()
    choice.toggle(garnish, garnishes[0]!)
    choice.resize({ ...gin, variantId: 'gin-double', groupIds: ['garnish'] })
    expect(choice.choosing.value?.item.variantId).toBe('gin-double')
    expect(choice.choosing.value?.picks).toEqual([{ groupId: 'garnish', key: 'lime' }])
  })
})

describe('useBarTillBasket and useBarTillKeep', () => {
  it('prices the basket, asks the age question and says it as the server takes it', () => {
    stubTill()
    const menu = ref<Menu | null>(menuOf())
    const basket = useBarTillBasket(menu, useBarTillCatalogue(menu))
    expect(basket.value()).toBeNull()
    basket.fill([{ variantId: 'ale-pint', picks: [], quantity: 2, discount: { amountMinor: 100, reasonTermId: 'staff' } }, { variantId: 'gin', picks: [{ groupId: 'mixer', key: 'tonic' }], quantity: 1 }, { variantId: 'gone', picks: [], quantity: 1 }])
    expect(basket.lines.value).toHaveLength(2)
    expect(basket.total.value).toBe(1200)
    expect(basket.ageUnanswered.value).toBe(true)
    basket.answer.value = 'id_checked'
    basket.idType.value = 'passport'
    expect(basket.value()).toEqual(expect.objectContaining({ outletId: 'bar', expectedTotalMinor: 1200, ageCheck: 'id_checked', idType: 'passport' }))
    expect(basket.value()?.lines).toEqual([{ variantId: 'ale-pint', quantity: 2, discount: { amountMinor: 100, reasonTermId: 'staff' } }, { variantId: 'gin', quantity: 1, choices: [{ groupId: 'mixer', key: 'tonic' }] }])
    menu.value = null
    expect(basket.idTypes.value).toEqual([])
  })

  it('brings back a basket a reload left, once, for this outlet and while recent', () => {
    const { stored } = stubTill()
    const menu = ref<Menu | null>(menuOf())
    const catalogue = useBarTillCatalogue(menu)
    const kept = { avoid: ref(['milk']), refused: ref<Refused | null>({ at: 1, reason: 'No ID' }) }
    const first = useBarTillBasket(menu, catalogue)
    first.fill([{ variantId: 'cola', picks: [], quantity: 3 }])
    first.answer.value = 'not_needed'
    useBarTillKeep(menu, first, kept).keep()
    const again = useBarTillBasket(menu, catalogue)
    const back = { avoid: ref<string[]>([]), refused: ref<Refused | null>(null) }
    const keeper = useBarTillKeep(menu, again, back)
    expect(keeper.restore()).toBe(true)
    expect(again.lines.value.map(l => l.quantity)).toEqual([3])
    expect([again.clientKey.value, again.answer.value, back.avoid.value, back.refused.value]).toEqual([first.clientKey.value, 'not_needed', ['milk'], { at: 1, reason: 'No ID' }])
    expect(keeper.restore()).toBe(false)
    const skipped = useBarTillKeep(menu, useBarTillBasket(menu, catalogue), back)
    skipped.skip()
    expect(skipped.restore()).toBe(false)
    const other = ref<Menu | null>(menuOf({ outletId: 'kiosk' }))
    expect(useBarTillKeep(other, useBarTillBasket(other, catalogue), back).restore()).toBe(false)
    stored.set('bar.till.basket', '{')
    expect(useBarTillKeep(menu, useBarTillBasket(menu, catalogue), back).restore()).toBe(false)
    expect(useBarTillKeep(ref(null), first, back).restore()).toBe(false)
  })

  it('starts empty when storage is blocked', () => {
    stubTill()
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => { throw new Error('blocked') } })
    const menu = ref<Menu | null>(menuOf())
    const basket = useBarTillBasket(menu, useBarTillCatalogue(menu))
    const kept = { avoid: ref<string[]>([]), refused: ref<Refused | null>(null) }
    expect(() => useBarTillKeep(menu, basket, kept).keep()).not.toThrow()
    useBarTillKeep(ref(null), basket, kept).keep()
    expect(useBarTillKeep(menu, basket, kept).restore()).toBe(false)
  })
})

function saleOf(over: Partial<Menu> = {}) {
  const app = stubTill()
  const menu = ref<Menu | null>(menuOf(over))
  const catalogue = useBarTillCatalogue(menu)
  const values: unknown[] = []
  const receipts: Receipt[] = []
  const locked = ref(false)
  const sale = useBarTillSale({
    menu,
    catalogue,
    locked: () => locked.value,
    money: minor => `£${(minor / 100).toFixed(2)}`,
    reasonOf: id => `reason ${id}`,
    tell: { value: v => values.push(v), receipt: r => receipts.push(r) },
  })
  const lastReceipt = () => receipts[receipts.length - 1]!
  return { ...app, menu, catalogue, sale, values, receipts, lastReceipt, locked, avoid: sale.avoid, refused: sale.refused }
}

describe('useBarTillSale', () => {
  it('adds, counts and takes off lines, and says the sale each time', () => {
    const { sale, values, lastReceipt, stored } = saleOf()
    sale.add(cola)
    sale.add(cola)
    expect(lastReceipt().lines).toEqual([expect.objectContaining({ label: 'Cola', quantity: 2, amountMinor: 400, detail: 'bar.desk.each {"count":2,"amount":"£2.00"}' })])
    expect(lastReceipt().added?.label).toBe('Cola')
    expect(values[values.length - 1]).toEqual(expect.objectContaining({ expectedTotalMinor: 400 }))
    expect(stored.has('bar.till.basket')).toBe(true)
    lastReceipt().lines[0]!.fewer()
    expect(sale.lines.value[0]?.quantity).toBe(1)
    lastReceipt().lines[0]!.more()
    lastReceipt().added!.undo()
    expect(sale.lines.value[0]?.quantity).toBe(1)
    expect(sale.last.value).toBeNull()
    sale.set(sale.lines.value[0]!, 200)
    expect(sale.lines.value[0]?.quantity).toBe(99)
    sale.set(sale.lines.value[0]!, 0)
    expect(sale.lines.value).toEqual([])
    expect(values[values.length - 1]).toBeNull()
  })

  it('asks the age question once for the basket, and keeps the answer on the receipt', () => {
    const { sale, lastReceipt } = saleOf()
    sale.add(ale)
    expect(sale.prompt.value?.entry?.item).toEqual(ale)
    expect(sale.lines.value).toEqual([])
    sale.answerPrompt('id_checked', 'passport')
    expect(sale.lines.value).toHaveLength(1)
    expect(lastReceipt().note?.text).toBe('bar.desk.answer.id {"id":"bar.desk.id-types.passport"}')
    sale.add(ale)
    expect(sale.lines.value[0]?.quantity).toBe(2)
    lastReceipt().note!.action.run()
    sale.answerPrompt('id_checked')
    expect(lastReceipt().note?.text).toBe('bar.desk.answer.checked')
    lastReceipt().note!.action.run()
    expect(sale.prompt.value).toEqual({ entry: null, quantity: 0 })
    sale.answerPrompt('not_needed')
    expect(lastReceipt().note?.text).toBe('bar.desk.answer.over {"age":25}')
    sale.set(sale.lines.value[0]!, 0)
    expect(sale.answer.value).toBeNull()
  })

  it('adds nothing age-restricted while a refusal stands, and nothing while locked', () => {
    const { sale, refused, toasts, locked } = saleOf()
    refused.value = { at: 1, reason: 'No ID' }
    sale.add(ale)
    expect(sale.lines.value).toEqual([])
    expect(toasts[0]?.title).toBe('bar.desk.refused.blocked')
    locked.value = true
    sale.add(cola)
    expect(sale.lines.value).toEqual([])
  })

  it('takes a discount off a line, never more than it costs', () => {
    const { sale, locked, lastReceipt } = saleOf()
    sale.add(cola)
    sale.add(cola)
    sale.applyDiscount('cola', { amountMinor: 300, reasonTermId: 'staff' })
    expect(sale.total.value).toBe(100)
    expect(lastReceipt().lines[0]?.detail).toContain('bar.desk.discount.shown')
    lastReceipt().lines[0]!.fewer()
    expect(sale.lines.value[0]?.discount?.amountMinor).toBe(200)
    sale.applyDiscount('cola', null)
    expect(sale.total.value).toBe(200)
    locked.value = true
    sale.applyDiscount('cola', { amountMinor: 1, reasonTermId: 'staff' })
    sale.applyDiscount('none', null)
    expect(sale.total.value).toBe(200)
  })

  it('takes up a sale from elsewhere, and says it as its own', () => {
    const { sale, values } = saleOf()
    sale.adopt({ outletId: 'bar', clientKey: 'k1', lines: [{ variantId: 'ale-pint', quantity: 2 }], ageCheck: 'not_needed' })
    expect([sale.clientKey.value, sale.answer.value, sale.lines.value.length]).toEqual(['k1', 'not_needed', 1])
    expect(values[values.length - 1]).toMatchObject({ outletId: 'bar', clientKey: 'k1' })
    sale.adopt({ outletId: 'kiosk', clientKey: 'k2', lines: [] })
    expect(sale.clientKey.value).toBe('k1')
  })

  it('starts the next basket, and forgets a refusal for a new customer', () => {
    const { sale, refused, avoid } = saleOf()
    sale.add(cola)
    avoid.value = ['milk']
    refused.value = { at: 1, reason: 'No ID' }
    const key = sale.clientKey.value
    sale.newSale()
    expect([sale.lines.value.length, avoid.value, refused.value?.reason]).toEqual([0, [], 'No ID'])
    expect(sale.clientKey.value).not.toBe(key)
    sale.newCustomer()
    expect(refused.value).toBeNull()
  })

  it('opens with a sale given from elsewhere, or an empty basket', () => {
    const { sale, values } = saleOf()
    sale.open({ outletId: 'bar', clientKey: 'k9', lines: [{ variantId: 'cola', quantity: 3 }] })
    expect([sale.clientKey.value, sale.lines.value[0]?.quantity]).toEqual(['k9', 3])
    sale.open({ outletId: 'kiosk', clientKey: 'k2', lines: [] })
    expect(sale.lines.value).toEqual([])
    expect(values[values.length - 1]).toBeNull()
  })

  it('starts again when the till empties it, ending a refusal only after a payment', () => {
    const { sale, refused } = saleOf()
    sale.add(cola)
    refused.value = { at: 1, reason: 'No ID' }
    const key = sale.clientKey.value
    sale.emptied(false)
    expect([sale.lines.value.length, refused.value?.reason, sale.clientKey.value === key]).toEqual([0, 'No ID', false])
    sale.settleTab({ id: 'tab1', kind: 'staff', name: 'Sam', totalMinor: 500 })
    sale.emptied(true)
    expect([sale.settling.value, refused.value]).toEqual([null, null])
  })

  it('settles a tab instead of a basket, with a receipt address once it is valid', async () => {
    vi.useFakeTimers()
    const { sale, values, lastReceipt, toasts } = saleOf()
    sale.add(cola)
    sale.settleTab({ id: 'tab1', kind: 'floating', name: 'Sam', totalMinor: 1250 })
    expect(sale.lines.value).toEqual([])
    expect(values[values.length - 1]).toEqual({ outletId: 'bar', tabId: 'tab1', expectedTotalMinor: 1250 })
    expect(lastReceipt().note?.text).toBe('bar.tabs.settling {"name":"Sam"}')
    sale.add(cola)
    expect(toasts[toasts.length - 1]).toEqual(expect.objectContaining({ color: 'warning' }))
    sale.receiptTo.value = 'sam@example.org'
    await nextTick()
    vi.advanceTimersByTime(300)
    expect(values[values.length - 1]).toEqual(expect.objectContaining({ email: 'sam@example.org' }))
    lastReceipt().note!.action.run()
    expect(sale.settling.value).toBeNull()
    expect(values[values.length - 1]).toBeNull()
  })
})

describe('useBarTillRefusal', () => {
  function refusalOf(fail = false) {
    const parts = saleOf()
    const app = stubApp(null, { fail: () => (fail ? { reason: 'Closed' } : undefined) })
    vi.stubGlobal('watch', watch)
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} })
    const reasons = ref([{ value: 'no-id', label: 'No ID' }])
    const refusal = useBarTillRefusal({ menu: parts.menu, sale: parts.sale, reasons, label: parts.catalogue.label })
    return { ...parts, calls: app.calls, toasts: app.toasts, refusal }
  }

  it('refuses the restricted lines from the question, and the rest of the sale carries on', async () => {
    const { sale, refusal, calls, refused } = refusalOf()
    sale.add(cola)
    sale.add(ale)
    refusal.refuseFromPrompt()
    expect(refusal.refusing.value?.entry?.item).toEqual(ale)
    expect(refusal.restrictedNames.value).toBe('Ale, Pint')
    expect(refusal.scoped.value).toBe(true)
    refusal.backToPrompt()
    expect(sale.prompt.value?.entry?.item).toEqual(ale)
    refusal.refuseFromPrompt()
    refusal.refusing.value!.description = ' Tall, red coat '
    await refusal.refuse('no-id')
    expect(calls[0]).toEqual({ path: '/api/bar/age-checks/refusals', options: { method: 'POST', body: { outletId: 'bar', variantId: 'ale-pint', reasonTermId: 'no-id', description: 'Tall, red coat', basketKey: sale.clientKey.value, scope: 'restricted' } } })
    expect(refused.value?.reason).toBe('No ID')
    expect(sale.lines.value.map(l => l.item.product)).toEqual(['Cola'])
  })

  it('refuses the whole sale from the toolbar, and the next basket is a new one', async () => {
    const { sale, refusal, calls } = refusalOf()
    sale.add(cola)
    const key = sale.clientKey.value
    refusal.refuseFromPanel()
    expect(refusal.refusing.value?.scope).toBe('all')
    await refusal.refuse('no-id')
    expect(calls[0]?.options?.body).toEqual({ outletId: 'bar', variantId: null, reasonTermId: 'no-id', description: null, scope: 'all' })
    expect(sale.lines.value).toEqual([])
    expect(sale.clientKey.value).not.toBe(key)
  })

  it('keeps the window open with what went wrong', async () => {
    const { refusal } = refusalOf(true)
    refusal.refuseFromPanel()
    await refusal.refuse('no-id')
    expect(refusal.problem.value?.reason).toBe('Closed')
    expect(refusal.saving.value).toBe(false)
    refusal.refusing.value = null
    await refusal.refuse('no-id')
  })
})
