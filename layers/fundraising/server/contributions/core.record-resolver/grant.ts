// A grant application, named by what it is for.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string }>('SELECT title FROM fundraising_grant_applications WHERE id = ?', id)
    return row ? { title: row.title, to: `/console/fundraising/grants/${id}` } : null
  },
}
