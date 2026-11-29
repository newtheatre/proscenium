// A collection for another charity, named by the charity, and the Collections page.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ name: string | null }>('SELECT beneficiary_name AS name FROM fundraising_collections WHERE id = ?', id)
    return row ? { title: row.name ?? id, to: '/console/fundraising/collections' } : null
  },
}
