// A contest's title, on its election's page.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string, electionId: string }>('SELECT title, election_id AS electionId FROM elections_contests WHERE id = ?', id)
    return row ? { title: row.title, to: `/console/elections/${row.electionId}`, parent: { type: 'elections.election', id: row.electionId } } : null
  },
}
