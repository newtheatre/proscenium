// Elections as a report's breakdown, cancelled and draft ones left out.
import { all } from '#kit'

export default {
  label: 'elections.report-keys.election',
  async values() {
    return (await all<{ id: string, title: string }>('SELECT id, title FROM elections_elections WHERE state NOT IN (\'draft\', \'cancelled\') ORDER BY voting_closes_at DESC, id')).map(r => ({ value: r.id, label: r.title }))
  },
}
