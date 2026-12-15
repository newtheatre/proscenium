// Where a booking is worked (0009): at its own performances, so someone on shift for one of them now
// may open it. A booking with no performance, such as a pass sold on its own, is worked at none.
import { all } from '#kit'

export default {
  type: 'box-office.order',
  async where(id: string) {
    const rows = await all<{ performance_id: string }>('SELECT DISTINCT performance_id FROM box_office_order_lines WHERE order_id = ? AND performance_id IS NOT NULL', id)
    return rows.length ? { performances: rows.map(r => r.performance_id) } : null
  },
}
