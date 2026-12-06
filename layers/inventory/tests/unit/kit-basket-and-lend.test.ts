// Borrow kit's basket and lending from a department: what is chosen, and what a scan or a clash does.
import { computed, nextTick, reactive, ref, watch, type Ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { readLabel } from '../../app/utils/items'
import type { CatalogueItem } from '../../shared/borrowing'
import type { CatalogueRow } from '../../app/utils/catalogue'
import { useKitBasket } from '../../app/composables/useKitBasket'
import { useLendForm } from '../../app/composables/useLendForm'

afterEach(() => vi.unstubAllGlobals())

const catalogueItem = (id: string, over: Partial<CatalogueItem> = {}) => ({ id, tag: id.toUpperCase(), name: 'Lamp', category: 'Lighting', departmentId: 'tech', department: 'Technical', tracking: 'individual', available: 1, ...over }) as CatalogueItem

function basket() {
  const state = new Map<string, { value: unknown }>()
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useState', (key: string, init: () => unknown) => {
    if (!state.has(key)) state.set(key, ref(init()))
    return state.get(key)
  })
  return useKitBasket()
}

describe('useKitBasket', () => {
  it('adds an item once, and removes or clears', () => {
    const b = basket()
    const lamp = catalogueItem('a')
    b.add(lamp)
    b.add(lamp)
    b.add(catalogueItem('b'))
    expect(b.lines.value.map(l => [l.item.id, l.quantity])).toEqual([['a', 1], ['b', 1]])
    expect(b.has('a')).toBe(true)
    b.remove('a')
    expect(b.has('a')).toBe(false)
    b.clear()
    expect(b.lines.value).toEqual([])
    expect(b.dates.value).toEqual({ start: '', end: '' })
  })

  it('names each department once', () => {
    const b = basket()
    b.add(catalogueItem('a'))
    b.add(catalogueItem('b'))
    b.add(catalogueItem('c', { departmentId: 'cos', department: 'Costume' }))
    expect(b.departments.value).toEqual(['Technical', 'Costume'])
  })

  it('sets how many of a row of alike items are in, skipping those taken', () => {
    const b = basket()
    const row = { key: 'k', name: 'Lamp', category: 'Lighting', photo: null, available: 3, items: [catalogueItem('a'), catalogueItem('b', { available: 0 }), catalogueItem('c'), catalogueItem('d')] } as CatalogueRow
    expect(b.countOf(row)).toBe(0)
    b.setCount(row, 2)
    expect(b.lines.value.map(l => l.item.id)).toEqual(['a', 'c'])
    expect(b.countOf(row)).toBe(2)
    b.setCount(row, 3)
    expect(b.countOf(row)).toBe(3)
    b.setCount(row, 1)
    expect(b.lines.value.map(l => l.item.id)).toEqual(['a'])
    b.setCount(row, 0)
    expect(b.lines.value).toEqual([])
  })
})

const departments = ref([{ id: 'tech', name: 'Technical' }, { id: 'cos', name: 'Costume' }])
const lendable = (id: string, over: Record<string, unknown> = {}) => ({ id, tag: id.toUpperCase(), name: `Item ${id}`, departmentId: 'tech', lendable: true, state: 'active', ...over })
const items = [lendable('a'), lendable('b', { departmentId: 'cos' }), lendable('c', { lendable: false }), lendable('d', { state: 'retired' }), lendable('e')]

function lend(asked?: string, reply: unknown = { loanId: 'loan1' }, fail = false, mine = departments, loanDays?: Ref<number | undefined>) {
  const app = stubApp(null, { reply: () => reply, fail: () => fail ? { reason: 'clash', detail: { a: 1, zz: 1 } } as never : undefined })
  vi.stubGlobal('reactive', reactive)
  vi.stubGlobal('watch', watch)
  vi.stubGlobal('nextTick', nextTick)
  vi.stubGlobal('readLabel', readLabel)
  vi.stubGlobal('useRefusal', () => ({ toRefusal: (e: unknown) => e }))
  vi.stubGlobal('useRoute', () => ({ query: { item: asked } }))
  vi.stubGlobal('useAPI', () => ({ data: ref({ items }) }))
  vi.stubGlobal('useDates', () => ({ today: () => '2027-09-30', addDays: (d: string, n: number) => `${d}+${n}` }))
  return { lend: useLendForm(mine, loanDays), app }
}

describe('useLendForm choices', () => {
  it('offers the department\'s active lendable items, and clears them on a change of department', async () => {
    const { lend: l } = lend()
    expect(l.form.departmentId).toBe('tech')
    expect(l.itemItems.value).toEqual([{ value: 'a', label: 'A · Item a' }, { value: 'e', label: 'E · Item e' }])
    l.form.itemIds = ['a']
    l.form.departmentId = 'cos'
    await nextTick()
    expect(l.form.itemIds).toEqual([])
    expect(l.itemItems.value.map(i => i.value)).toEqual(['b'])
    expect(l.kindItems.value).toEqual([{ value: 'outside', label: 'inventory.lend.kind.outside' }, { value: 'member', label: 'inventory.lend.kind.member' }])
  })

  it('arrives with the item from an item\'s page chosen, in its department', async () => {
    const { lend: l } = lend('b')
    await vi.waitFor(() => expect(l.form.itemIds).toEqual(['b']))
    expect(l.form.departmentId).toBe('cos')
  })

  it('ignores an item that is not found or whose department the person cannot lend from', async () => {
    const missing = lend('nope').lend
    await nextTick()
    expect(missing.form.itemIds).toEqual([])
    const away = lend('b', undefined, false, ref([departments.value[0]!])).lend
    await nextTick()
    expect(away.form.itemIds).toEqual([])
    expect(away.form.departmentId).toBe('tech')
  })
})

describe('useLendForm dates', () => {
  it('starts at today for the usual loan length once it is known, and leaves chosen dates alone', async () => {
    const days = ref<number | undefined>(undefined)
    const { lend: l } = lend(undefined, undefined, false, departments, days)
    expect(l.form.dates).toEqual({ start: '', end: '' })
    days.value = 14
    await nextTick()
    expect(l.form.dates).toEqual({ start: '2027-09-30', end: '2027-09-30+14' })
    l.form.dates = { start: '2027-10-01', end: '2027-10-03' }
    days.value = 7
    await nextTick()
    expect(l.form.dates).toEqual({ start: '2027-10-01', end: '2027-10-03' })
  })

  it('leaves the dates empty with no loan length', () => {
    expect(lend().lend.form.dates).toEqual({ start: '', end: '' })
  })
})

describe('useLendForm scanning', () => {
  it('adds a scanned tag or address, switching department while nothing is chosen', async () => {
    const { lend: l } = lend()
    expect(l.addScanned(' e ')).toBe(true)
    await nextTick()
    expect(l.form.itemIds).toEqual(['e'])
    expect(l.addScanned('https://x.test/console/inventory/items/a')).toBe(true)
    await nextTick()
    expect(l.form.itemIds).toEqual(['e', 'a'])
    expect(l.addScanned('a')).toBe(true)
    await nextTick()
    expect(l.form.itemIds).toEqual(['e', 'a'])
  })

  it('refuses what cannot be lent, is unknown, or is from another department once some are chosen', async () => {
    const { lend: l } = lend()
    expect(l.addScanned('C')).toBe(false)
    expect(l.addScanned('D')).toBe(false)
    expect(l.addScanned('ZZ')).toBe(false)
    l.form.itemIds = ['a']
    expect(l.addScanned('B')).toBe(false)
    l.form.itemIds = []
    expect(l.addScanned('B')).toBe(true)
    expect(l.form.departmentId).toBe('cos')
  })
})

describe('useLendForm send', () => {
  it('sends an outside borrower\'s details and gives back the loan', async () => {
    const { lend: l, app } = lend()
    Object.assign(l.form, { borrowerName: 'Sam', borrowerEmail: 's@x.test', purpose: 'Show', itemIds: ['a'], dates: { start: '2026-03-01', end: '2026-03-05' }, borrowerAccountId: 'acc' })
    expect(await l.send()).toBe('loan1')
    expect(app.calls[0]!.options!.body).toEqual({ departmentId: 'tech', kind: 'outside', borrowerAccountId: null, borrowerName: 'Sam', borrowerEmail: 's@x.test', purpose: 'Show', startsOn: '2026-03-01', dueBackOn: '2026-03-05', itemIds: ['a'] })
  })

  it('sends a member by account instead', async () => {
    const { lend: l, app } = lend()
    Object.assign(l.form, { kind: 'member', borrowerAccountId: 'acc', borrowerName: 'Ignored' })
    await l.send()
    expect(app.calls[0]!.options!.body).toMatchObject({ borrowerAccountId: 'acc', borrowerName: null, borrowerEmail: null })
  })

  it('keeps a refusal and names the items in the way', async () => {
    const { lend: l } = lend(undefined, {}, true)
    expect(await l.send()).toBeNull()
    expect(l.refusal.value).toMatchObject({ reason: 'clash' })
    expect(l.clashes.value).toEqual(['A · Item a', 'zz'])
  })
})
