// A checklist as Admin › Checklists edits it, and as the server takes it.
import { describe, expect, it } from 'vitest'
import { blankChecklistItem, checklistBody, checklistChanged, checklistForm, moveChecklistItem, type Checklist } from '../../app/composables/useChecklistForm'

const list: Checklist = {
  id: 'open',
  name: 'Opening the house',
  moment: 'pre-show',
  venueId: null,
  dutyId: 'duty-1',
  archivedAt: null,
  items: [
    { id: 'i1', label: 'Lights on', help: null, kind: 'tick', unit: null, required: true },
    { id: 'i2', label: 'Fridge', help: ' Back bar ', kind: 'reading', unit: '°C', required: false },
  ],
}

describe('checklistForm', () => {
  it('starts a new list with one empty item, at any venue and for any duty', () => {
    const f = checklistForm()
    expect(f).toEqual(expect.objectContaining({ name: '', moment: 'pre-show', venueId: 'any', dutyId: 'any' }))
    expect(f.items).toEqual([expect.objectContaining({ label: '', kind: 'tick', unit: '', required: true })])
    expect(blankChecklistItem().key).not.toBe(blankChecklistItem().key)
  })

  it('opens a saved list with its items keyed by their ids', () => {
    const f = checklistForm(list)
    expect([f.venueId, f.dutyId]).toEqual(['any', 'duty-1'])
    expect(f.items.map(i => [i.key, i.unit])).toEqual([['i1', ''], ['i2', '°C']])
  })
})

describe('checklistBody', () => {
  it('trims, leaves out items with no words, and gives a tick no unit', () => {
    const f = checklistForm(list)
    f.name = ' Opening '
    f.venueId = 'studio'
    f.dutyId = 'any'
    f.items[0]!.unit = 'ignored'
    f.items.push({ ...blankChecklistItem(), label: ' New reading ', kind: 'reading', unit: '  ' }, { ...blankChecklistItem(), label: '   ' })
    expect(checklistBody(f)).toEqual({
      name: 'Opening',
      moment: 'pre-show',
      venueId: 'studio',
      dutyId: null,
      items: [
        { id: 'i1', label: 'Lights on', help: null, kind: 'tick', unit: null, required: true },
        { id: 'i2', label: 'Fridge', help: 'Back bar', kind: 'reading', unit: '°C', required: false },
        { label: 'New reading', help: null, kind: 'reading', unit: null, required: true },
      ],
    })
  })
})

describe('moveChecklistItem', () => {
  it('moves an item in place, and nothing past either end', () => {
    const items = checklistForm(list).items
    moveChecklistItem(items, 0, 1)
    expect(items.map(i => i.key)).toEqual(['i2', 'i1'])
    moveChecklistItem(items, 1, 2)
    moveChecklistItem(items, 0, -1)
    moveChecklistItem(items, 1, 1)
    expect(items.map(i => i.key)).toEqual(['i2', 'i1'])
  })
})

describe('checklistChanged', () => {
  it('is false for a list as it opened and for a new one with nothing typed', () => {
    expect(checklistChanged(checklistForm(list), list)).toBe(false)
    const f = checklistForm()
    f.name = '  '
    expect(checklistChanged(f)).toBe(false)
  })

  it('is true once a name, an item or the order differs', () => {
    const named = checklistForm()
    named.name = 'Closing'
    expect(checklistChanged(named)).toBe(true)
    const moved = checklistForm(list)
    moveChecklistItem(moved.items, 0, 1)
    expect(checklistChanged(moved, list)).toBe(true)
    const added = checklistForm(list)
    added.items.push({ ...blankChecklistItem(), label: 'Doors' })
    expect(checklistChanged(added, list)).toBe(true)
  })
})
