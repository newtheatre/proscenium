// A till panel's side of the contract (docs/kit/README.md, "Till panels"): what it said, what it was
// given by another device or a reload, and how the till emptied it.
import { nextTick, reactive } from 'vue'
import { describe, expect, it } from 'vitest'
import { useTillPanel } from '../../app/composables/useTillPanel'

interface Sale { count: number }

function panel(start: { modelValue?: unknown, locked?: boolean } = {}) {
  const props = reactive<{ modelValue: unknown, locked: boolean }>({ modelValue: start.modelValue, locked: start.locked ?? false })
  const given: Sale[] = []
  const emptied: { paid: boolean, byTill: boolean }[] = []
  const emitted: unknown[] = []
  // As the till does: what the panel says becomes its value.
  const emit = (_: 'update:modelValue', value: unknown) => {
    emitted.push(value)
    props.modelValue = value
  }
  const mine = useTillPanel<Sale>(props, emit, { given: v => given.push(v), emptied: how => emptied.push(how) })
  return { props, mine, given, emptied, emitted }
}

describe('useTillPanel', () => {
  it('says the sale to the till, and hears nothing back of its own word', async () => {
    const { mine, emitted, given, emptied } = panel()
    mine.say({ count: 2 })
    await nextTick()
    expect(emitted).toEqual([{ count: 2 }])
    expect(given).toEqual([])
    expect(emptied).toEqual([])
  })

  it('is given a sale it did not say, as from a linked device or a payment picked up', async () => {
    const { props, mine, given } = panel()
    mine.say({ count: 2 })
    await nextTick()
    props.modelValue = { count: 3 }
    await nextTick()
    expect(given).toEqual([{ count: 3 }])
  })

  it('is not given the same sale again when only the lock changes', async () => {
    const { props, mine, given } = panel()
    mine.say({ count: 2 })
    await nextTick()
    props.locked = true
    await nextTick()
    expect(given).toEqual([])
  })

  it('is given a sale another device holds when the lock changes and it has not taken it up', async () => {
    const { props, given } = panel({ modelValue: { count: 4 } })
    props.locked = true
    await nextTick()
    expect(given).toEqual([{ count: 4 }])
  })

  it('knows the till emptied it after a payment', async () => {
    const { props, mine, emptied } = panel()
    mine.say({ count: 2 })
    props.locked = true
    await nextTick()
    props.modelValue = null
    props.locked = false
    await nextTick()
    expect(emptied).toEqual([{ paid: true, byTill: true }])
  })

  it('knows the till emptied it when the sale was cleared', async () => {
    const { props, mine, emptied } = panel()
    mine.say({ count: 2 })
    await nextTick()
    props.modelValue = null
    await nextTick()
    expect(emptied).toEqual([{ paid: false, byTill: true }])
  })

  it('knows its own word that there is nothing from the till emptying it', async () => {
    const { mine, emptied } = panel()
    mine.say({ count: 2 })
    await nextTick()
    mine.say(null)
    await nextTick()
    expect(emptied).toEqual([{ paid: false, byTill: false }])
  })

  it('hears that a customer has paid while it held nothing', async () => {
    const { props, mine, emptied } = panel()
    mine.say(null)
    await nextTick()
    emptied.length = 0
    props.locked = true
    await nextTick()
    props.locked = false
    await nextTick()
    expect(emptied).toEqual([{ paid: false, byTill: false }, { paid: true, byTill: false }])
  })

  it('says whether a value is one it did not say', () => {
    const { mine } = panel()
    mine.say({ count: 2 })
    expect(mine.fromElsewhere({ count: 2 })).toBe(false)
    expect(mine.fromElsewhere({ count: 5 })).toBe(true)
    expect(mine.fromElsewhere(null)).toBe(false)
  })

  it('is emptied by the till once for each sale', async () => {
    const { props, mine, emptied } = panel()
    mine.say({ count: 2 })
    await nextTick()
    props.modelValue = null
    await nextTick()
    props.locked = true
    await nextTick()
    expect(emptied.map(e => e.byTill)).toEqual([true, false])
  })
})
