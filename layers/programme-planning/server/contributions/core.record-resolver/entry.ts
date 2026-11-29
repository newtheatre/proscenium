// An entry's working title, under its plan, opening its page (screen 6).
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ plan_id: string, title: string }>('SELECT plan_id, title FROM programme_planning_entries WHERE id = ?', id)
    return row ? { title: row.title, to: `/console/programme/entries/${id}`, parent: { type: 'programme-planning.plan', id: row.plan_id } } : null
  },
}
