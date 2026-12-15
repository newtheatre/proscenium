// A production's people as one list (UI-47): the team and core's credits, joined by the credit each
// team member holds (PD-02, PD-09). Grouped by credit section, in the programme's order, because a
// credit with no team position has a section and no department.
import type { CreditedRow, TeamRow } from './productions'

export interface CreditLine { id: string, accountId: string | null, creditedName: string, role: string, sectionTermId: string }
export interface SectionLine { id: string, label: string, retired: boolean }

export interface PersonRow<C extends CreditLine = CreditLine> {
  /** The team member's id, or the credit's for someone credited only. */
  key: string
  name: string
  member: TeamRow | null
  credit: C | null
  /** PD-07: a credited account not on the team, which a lead may add. */
  offer: CreditedRow | null
}

export interface PeopleGroup<C extends CreditLine = CreditLine> {
  id: string
  label: string
  rows: PersonRow<C>[]
  /** Every credit in the section in its saved order, including those of people who left: what a move saves. */
  order: string[]
}

export interface People<C extends CreditLine = CreditLine> {
  groups: PeopleGroup<C>[]
  /** Current team members whose credit is gone, until the daily job gives them a hidden one (PD-09). */
  uncredited: PersonRow<C>[]
  left: PersonRow<C>[]
}

export function mergePeople<C extends CreditLine>(input: { credits: C[], sections: SectionLine[], current: TeamRow[], left: TeamRow[], credited: CreditedRow[] }): People<C> {
  const byId = new Map(input.credits.map(c => [c.id, c]))
  const holder = new Map<string, TeamRow>()
  for (const m of input.current) if (m.creditId && byId.has(m.creditId) && !holder.has(m.creditId)) holder.set(m.creditId, m)
  const leftHolder = new Map<string, TeamRow>()
  for (const m of input.left) if (m.creditId && byId.has(m.creditId) && !holder.has(m.creditId) && !leftHolder.has(m.creditId)) leftHolder.set(m.creditId, m)
  const offers = new Map(input.credited.map(o => [o.creditId, o]))

  const groups = input.sections.flatMap((section): PeopleGroup<C>[] => {
    const credits = input.credits.filter(c => c.sectionTermId === section.id)
    const rows = credits.flatMap((credit): PersonRow<C>[] => {
      if (leftHolder.has(credit.id)) return []
      const member = holder.get(credit.id) ?? null
      return [{ key: member?.teamMemberId ?? credit.id, name: member?.name ?? credit.creditedName, member, credit, offer: member ? null : offers.get(credit.id) ?? null }]
    })
    return rows.length ? [{ id: section.id, label: section.label, rows, order: credits.map(c => c.id) }] : []
  })
  const row = (member: TeamRow, credit: C | null): PersonRow<C> => ({ key: member.teamMemberId, name: member.name, member, credit, offer: null })
  return {
    groups,
    uncredited: input.current.filter(m => !m.creditId || holder.get(m.creditId) !== m).map(m => row(m, null)),
    left: input.left.map(m => row(m, leftHolder.get(m.creditId ?? '') === m ? byId.get(m.creditId!)! : null)),
  }
}

/** A section's saved order with one credit moved to where another stands, as a drag or a menu move asks. */
export function moveCredit(order: readonly string[], moving: string, target: string): string[] {
  const from = order.indexOf(moving)
  const to = order.indexOf(target)
  if (from < 0 || to < 0 || from === to) return [...order]
  const out = order.filter(id => id !== moving)
  out.splice(to, 0, moving)
  return out
}
