// The People tab's one list (UI-47): team rows and credit-only rows merged by the credit a team
// member holds, grouped and ordered as the programme prints them.
import { describe, expect, it } from 'vitest'
import { mergePeople, moveCredit } from '../../shared/people'
import type { CreditedRow, TeamRow } from '../../shared/productions'

const sections = [
  { id: 'sec_cast', label: 'Cast', retired: false },
  { id: 'sec_creative', label: 'Creative team', retired: false },
  { id: 'sec_old', label: 'Old', retired: true },
]
const credit = (id: string, sectionTermId: string, creditedName: string, role: string, accountId: string | null = null) => ({ id, accountId, creditedName, role, sectionTermId })
const member = (teamMemberId: string, name: string, creditId: string | null, leftOn: string | null = null): TeamRow => ({
  teamMemberId, accountId: `acc_${teamMemberId}`, name, positionId: 'pos', positionName: 'Director', departmentTermId: 'dep', departmentSlug: 'creative', departmentLabel: 'Creative',
  lead: false, characterName: null, joinedOn: '2026-11-01', leftOn, creditId, creditVisibility: creditId ? 'public' : null,
})

const credits = [
  credit('crd_grace', 'sec_cast', 'Grace Holloway', 'Young Woman', 'acc_grace'),
  credit('crd_ben', 'sec_cast', 'Ben Whitaker', 'Husband', 'acc_ben'),
  credit('crd_chloe', 'sec_cast', 'Chloe Bennett', 'Ensemble', 'acc_chloe'),
  credit('crd_sophie', 'sec_creative', 'Sophie Treadwell', 'Playwright'),
  credit('crd_lam', 'sec_creative', 'S. Lam', 'Director', 'acc_lam'),
]
const current = [member('tm_lam', 'Sophie Lam', 'crd_lam'), member('tm_grace', 'Grace Holloway', 'crd_grace'), member('tm_chloe', 'Chloe Bennett', 'crd_chloe')]
const left = [member('tm_ben', 'Ben Whitaker', 'crd_ben', '2026-11-20')]
const offered: CreditedRow = { creditId: 'crd_extra', accountId: 'acc_kit', name: 'Kit Fernandes', role: 'Guest musician', positionId: null }

describe('mergePeople', () => {
  it('puts a team member and someone credited only in the same section, in the credits\' order', () => {
    const { groups } = mergePeople({ credits, sections, current, left, credited: [] })
    expect(groups.map(g => [g.label, g.rows.map(r => [r.name, r.member ? 'team' : 'credit only'])])).toEqual([
      ['Cast', [['Grace Holloway', 'team'], ['Chloe Bennett', 'team']]],
      ['Creative team', [['Sophie Treadwell', 'credit only'], ['Sophie Lam', 'team']]],
    ])
  })

  it('names a team member by their account and keeps the printed name on their credit', () => {
    const lam = mergePeople({ credits, sections, current, left, credited: [] }).groups[1]!.rows[1]!
    expect([lam.key, lam.name, lam.credit?.creditedName, lam.credit?.role]).toEqual(['tm_lam', 'Sophie Lam', 'S. Lam', 'Director'])
  })

  it('moves someone who left below the divider with their credit, and keeps it in the section\'s order', () => {
    const people = mergePeople({ credits, sections, current, left, credited: [] })
    expect(people.left.map(r => [r.name, r.credit?.id])).toEqual([['Ben Whitaker', 'crd_ben']])
    expect(people.groups[0]!.order).toEqual(['crd_grace', 'crd_ben', 'crd_chloe'])
  })

  it('keeps a current member whose credit is gone, and someone who left without one', () => {
    const people = mergePeople({ credits, sections, current: [...current, member('tm_zara', 'Zara Ahmed', 'crd_gone')], left: [member('tm_molly', 'Molly Stevens', null, '2026-11-10')], credited: [] })
    expect(people.uncredited.map(r => r.name)).toEqual(['Zara Ahmed'])
    expect(people.left.map(r => [r.name, r.credit])).toEqual([['Molly Stevens', null]])
  })

  it('gives a credit back to a current member when someone who left held it before', () => {
    const rejoined = mergePeople({ credits, sections, current: [...current, member('tm_ben2', 'Ben Whitaker', 'crd_ben')], left, credited: [] })
    expect(rejoined.groups[0]!.rows.map(r => r.key)).toEqual(['tm_grace', 'tm_ben2', 'tm_chloe'])
    expect(rejoined.left.map(r => r.credit)).toEqual([null])
  })

  it('offers a credited account that is not on the team, and draws no empty or retired section', () => {
    const extra = credit('crd_extra', 'sec_creative', 'Kit Fernandes', 'Guest musician', 'acc_kit')
    const people = mergePeople({ credits: [...credits, extra], sections, current, left, credited: [offered] })
    expect(people.groups.flatMap(g => g.rows).filter(r => r.offer).map(r => r.name)).toEqual(['Kit Fernandes'])
    expect(people.groups.map(g => g.id)).not.toContain('sec_old')
    expect(mergePeople({ credits: [], sections, current: [], left: [], credited: [] }).groups).toEqual([])
  })
})

describe('moveCredit', () => {
  const order = ['a', 'gone', 'b', 'c']
  it('moves a credit up or down to where another stands, past one not shown in the list', () => {
    expect(moveCredit(order, 'b', 'a')).toEqual(['b', 'a', 'gone', 'c'])
    expect(moveCredit(order, 'a', 'b')).toEqual(['gone', 'b', 'a', 'c'])
    expect(moveCredit(order, 'c', 'b')).toEqual(['a', 'gone', 'c', 'b'])
  })
  it('leaves the order as it is for a move to itself or an unknown credit', () => {
    expect(moveCredit(order, 'a', 'a')).toEqual(order)
    expect(moveCredit(order, 'x', 'a')).toEqual(order)
  })
})
