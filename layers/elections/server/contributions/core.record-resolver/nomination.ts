// A nomination by its contest, on its election's nominations tab; it names no person.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string, contestId: string, electionId: string }>(`SELECT 'Nomination: ' || c.title AS title, c.id AS contestId, c.election_id AS electionId
      FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id WHERE n.id = ?`, id)
    return row ? { title: row.title, to: `/console/elections/${row.electionId}?tab=nominations`, parent: { type: 'elections.contest', id: row.contestId } } : null
  },
}
