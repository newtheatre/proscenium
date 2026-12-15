// A funding award: its title and page, with its line as parent so a grant on the budget reaches it.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ title: string, lineId: string }>('SELECT title, line_id AS lineId FROM budgets_awards WHERE id = ?', id)
    return row ? { title: row.title, to: `/console/budgets/awards/${id}`, parent: { type: 'budgets.line', id: row.lineId } } : null
  },
}
