// A sponsorship's sponsor and its console page.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ name: string }>('SELECT sponsor_name AS name FROM fundraising_sponsorships WHERE id = ?', id)
    return row ? { title: row.name, to: `/console/fundraising/sponsorships/${id}` } : null
  },
}
