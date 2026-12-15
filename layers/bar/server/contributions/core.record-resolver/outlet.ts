// An outlet's title, its name, and its page in Admin.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ name: string }>('SELECT name FROM bar_outlets WHERE id = ?', id)
    return row ? { title: row.name, to: `/admin/modules/bar/outlets/${id}` } : null
  },
}
