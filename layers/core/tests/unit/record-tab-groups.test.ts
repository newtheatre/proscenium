// A record page's tabs once other modules' contributions fold into the owner's groups (UI-46) or
// stand in for one of the owner's tabs (UI-47).
import { describe, expect, it } from 'vitest'
import { arrangeRecordTabs, tabHolding, type OwnTab } from '../../shared/record-tabs'

const own: OwnTab[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'dates', label: 'Dates', labelWithSections: 'Dates and tickets' },
  { id: 'credits', label: 'Credits' },
  { id: 'money', label: 'Money', sectionsOnly: true },
  { id: 'paperwork', label: 'Paperwork', sectionsOnly: true },
]
const tickets = { id: 'box-office.production', label: 'Tickets', within: 'dates' }
const budget = { id: 'budgets.production', label: 'Budget', within: 'money' }
const grants = { id: 'fundraising.production-grants', label: 'Grants', within: 'money', count: 2 }
const kit = { id: 'inventory.production', label: 'Kit' }

const shape = (tabs: ReturnType<typeof arrangeRecordTabs>) => tabs.map(t => [t.id, t.label, t.sections.map(s => s.id)])

describe('arrangeRecordTabs', () => {
  it('draws a contribution that names a group as a section of that tab, in declared order', () => {
    expect(shape(arrangeRecordTabs(own, [tickets, budget, grants, kit]))).toEqual([
      ['overview', 'Overview', []],
      ['dates', 'Dates and tickets', ['box-office.production']],
      ['credits', 'Credits', []],
      ['money', 'Money', ['budgets.production', 'fundraising.production-grants']],
      ['inventory.production', 'Kit', []],
    ])
  })

  it('leaves out a group with no section the viewer may open, and keeps an owner tab as it is today', () => {
    expect(shape(arrangeRecordTabs(own, [kit]))).toEqual([
      ['overview', 'Overview', []],
      ['dates', 'Dates', []],
      ['credits', 'Credits', []],
      ['inventory.production', 'Kit', []],
    ])
  })

  it('keeps a contribution naming a group the page does not have as a tab of its own', () => {
    const stray = { id: 'x.stray', label: 'Stray', within: 'people' }
    expect(shape(arrangeRecordTabs(own, [stray])).map(t => t[0])).toEqual(['overview', 'dates', 'credits', 'x.stray'])
  })

  it('adds up the counts of a group\'s sections for its badge', () => {
    const money = arrangeRecordTabs(own, [budget, grants]).find(t => t.id === 'money')
    expect(money?.count).toBe(2)
    expect(arrangeRecordTabs(own, [budget]).find(t => t.id === 'money')?.count).toBeUndefined()
  })
})

describe('a contribution that replaces an owner\'s tab (UI-47)', () => {
  const people = { id: 'productions.team', label: 'People', replaces: 'credits' }

  it('stands in the owner\'s tab\'s place, under its own id and label, and is not listed again', () => {
    expect(shape(arrangeRecordTabs(own, [tickets, people, kit]))).toEqual([
      ['overview', 'Overview', []],
      ['dates', 'Dates and tickets', ['box-office.production']],
      ['productions.team', 'People', []],
      ['inventory.production', 'Kit', []],
    ])
    expect(arrangeRecordTabs(own, [people]).find(t => t.id === 'productions.team')?.contributed).toBe(people)
  })

  it('leaves the owner\'s tab as it is when the contribution is absent, off or not open to the viewer', () => {
    expect(shape(arrangeRecordTabs(own, [tickets, kit])).map(t => t[0])).toEqual(['overview', 'dates', 'credits', 'inventory.production'])
  })

  it('stays a tab of its own when it names a tab the page lacks, and only the first may take a tab', () => {
    const stray = { id: 'x.stray', label: 'Stray', replaces: 'cast' }
    const second = { id: 'x.second', label: 'Second', replaces: 'credits' }
    expect(shape(arrangeRecordTabs(own, [stray])).map(t => t[0])).toEqual(['overview', 'dates', 'credits', 'x.stray'])
    expect(shape(arrangeRecordTabs(own, [people, second])).map(t => t[0])).toEqual(['overview', 'dates', 'productions.team', 'x.second'])
  })

  it('keeps the sections other modules draw within the tab it replaces', () => {
    const note = { id: 'x.note', label: 'Note', within: 'credits' }
    expect(arrangeRecordTabs(own, [people, note]).find(t => t.id === 'productions.team')?.sections.map(s => s.id)).toEqual(['x.note'])
  })

  it('opens for a link to the tab it replaced and for a link to itself', () => {
    const tabs = arrangeRecordTabs(own, [people])
    expect(tabHolding(tabs, 'credits')).toBe('productions.team')
    expect(tabHolding(tabs, 'productions.team')).toBe('productions.team')
    expect(tabHolding(arrangeRecordTabs(own, []), 'productions.team')).toBe('overview')
    expect(tabHolding(arrangeRecordTabs(own, []), 'credits')).toBe('credits')
  })
})

describe('tabHolding', () => {
  const tabs = arrangeRecordTabs(own, [tickets, budget, kit])
  it('lands a link to an old tab id on the group that now holds it', () => {
    expect(tabHolding(tabs, 'box-office.production')).toBe('dates')
    expect(tabHolding(tabs, 'budgets.production')).toBe('money')
  })
  it('keeps a tab that is still a tab, and falls back to the first for anything else', () => {
    expect(tabHolding(tabs, 'inventory.production')).toBe('inventory.production')
    expect(tabHolding(tabs, 'paperwork')).toBe('overview')
    expect(tabHolding(tabs, undefined)).toBe('overview')
  })
})
