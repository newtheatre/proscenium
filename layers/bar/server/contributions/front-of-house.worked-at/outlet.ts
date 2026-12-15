// Where a bar outlet is worked (0009): at any performance in the venue of its space, so someone on
// shift there now may sell at it. An outlet with no space is worked at none.
import { first } from '#kit'

export default {
  type: 'bar.outlet',
  async where(id: string) {
    const row = await first<{ venue_id: string }>('SELECT s.venue_id FROM bar_outlets o JOIN core_spaces s ON s.id = o.space_id WHERE o.id = ?', id)
    return row ? { venueId: row.venue_id } : null
  },
}
