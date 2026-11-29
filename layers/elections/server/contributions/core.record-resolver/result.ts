// A contest's result, on its election's results tab.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string, contestId: string, electionId: string }>(`SELECT 'Result: ' || c.title AS title, c.id AS contestId, c.election_id AS electionId
      FROM elections_results r JOIN elections_contests c ON c.id = r.contest_id WHERE r.id = ?`, id)
    return row ? { title: row.title, to: `/console/elections/${row.electionId}?tab=results`, parent: { type: 'elections.contest', id: row.contestId } } : null
  },
}
