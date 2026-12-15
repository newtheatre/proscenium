import { describe, expect, it } from 'vitest'
import { deskHoldUp, openingFor } from '../../app/utils/desk'
import { toGroups } from '../../app/utils/catalogue'
import type { DeskLine, DeskLoan } from '../../shared/desk'
import type { CatalogueItem } from '../../shared/borrowing'

const line = (id: string, tag: string, state: DeskLine['state']): DeskLine => ({ id, itemId: `kit_${id}`, tag, name: tag, tracking: 'individual', quantity: 1, returnedQuantity: 0, state, condition: 'good', withLineId: null, needs: [] })
const loanOf = (lines: DeskLine[]) => ({ id: 'kln_1', lines }) as unknown as DeskLoan

describe('opening a loan at the desk (S6)', () => {
  it('ticks the item scanned and takes the mode its line is in', () => {
    const loan = loanOf([line('a', 'LX-0001', 'out'), line('b', 'LX-0002', 'promised')])
    expect(openingFor(loan, 'lx-0001')).toEqual({ mode: 'back', tick: 'a' })
    expect(openingFor(loan, 'https://example.org/console/inventory/items/kit_b')).toEqual({ mode: 'out', tick: 'b' })
  })

  it('opens a loan number in Return when nothing is left to go out, and leaves the mode alone otherwise', () => {
    expect(openingFor(loanOf([line('a', 'LX-0001', 'out'), line('c', 'LX-0003', 'returned')]), 'kln_1')).toEqual({ mode: 'back', tick: null })
    expect(openingFor(loanOf([line('a', 'LX-0001', 'out'), line('b', 'LX-0002', 'promised')]), 'kln_1')).toEqual({ mode: null, tick: null })
  })
})

describe('what stops the desk sending (S6, K4)', () => {
  it('asks for something ticked first, in the words of the mode', () => {
    expect(deskHoldUp({ mode: 'out', ticked: 0, unmet: 0, canOverride: false, reason: false })).toBe('tick-out')
    expect(deskHoldUp({ mode: 'back', ticked: 0, unmet: 0, canOverride: false, reason: false })).toBe('tick-back')
  })

  it('asks for a reason from someone who may override, and says who may to anyone else', () => {
    expect(deskHoldUp({ mode: 'out', ticked: 2, unmet: 1, canOverride: true, reason: false })).toBe('choose-reason')
    expect(deskHoldUp({ mode: 'out', ticked: 2, unmet: 1, canOverride: false, reason: false })).toBe('needs-override')
  })

  it('lets it go once something is ticked and every need is met or overridden', () => {
    expect(deskHoldUp({ mode: 'out', ticked: 1, unmet: 0, canOverride: false, reason: false })).toBeNull()
    expect(deskHoldUp({ mode: 'out', ticked: 1, unmet: 1, canOverride: true, reason: true })).toBeNull()
    expect(deskHoldUp({ mode: 'back', ticked: 1, unmet: 0, canOverride: false, reason: false })).toBeNull()
  })
})

describe('the members\' catalogue as rows (S12)', () => {
  const item = (id: string, name: string, available: number | null, extra: Partial<CatalogueItem> = {}): CatalogueItem => ({ id, tag: id.toUpperCase(), name, category: 'Rigging', departmentId: 'lx', department: 'Lighting', tracking: 'individual', available, photo: null, ...extra })

  it('puts alike items in one row, counting those free, with the first photo any of them has', () => {
    const [group] = toGroups([item('a', 'Shackle', 1), item('b', 'Shackle', 0, { photo: '/p.jpg' }), item('c', 'Shackle', 1), item('d', 'Clamp', 1)], [{ id: 'lx', guidance: 'Ask at the cage.', contact: null }])
    expect(group).toMatchObject({ department: 'Lighting', guidance: 'Ask at the cage.' })
    expect(group!.rows.map(r => [r.name, r.items.length, r.available, r.photo])).toEqual([['Shackle', 3, 2, '/p.jpg'], ['Clamp', 1, 1, null]])
  })

  it('keeps each counted item its own row with its free quantity, and says nothing of freedom without dates', () => {
    const [group] = toGroups([item('e', 'Cable', 12, { tracking: 'counted' }), item('f', 'Cable', 3, { tracking: 'counted' }), item('g', 'Shackle', null)], [])
    expect(group!.rows.map(r => [r.items.length, r.available])).toEqual([[1, 12], [1, 3], [1, null]])
  })
})
