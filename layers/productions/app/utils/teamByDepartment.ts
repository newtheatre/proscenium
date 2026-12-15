import type { TeamRow } from '../../shared/productions'

/** A team in its given order, cut into departments in the order they first appear. */
export function teamByDepartment(team: readonly TeamRow[]): { id: string, label: string, members: TeamRow[] }[] {
  const out: { id: string, label: string, members: TeamRow[] }[] = []
  for (const m of team) {
    const group = out.find(g => g.id === m.departmentTermId) ?? out[out.push({ id: m.departmentTermId, label: m.departmentLabel, members: [] }) - 1]!
    group.members.push(m)
  }
  return out
}
