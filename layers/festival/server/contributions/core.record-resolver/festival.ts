// A festival's title is its season's name; its parent is the season, so a grant on a season reaches it.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ season_id: string, name: string }>('SELECT f.season_id, s.name FROM festival_festivals f JOIN core_seasons s ON s.id = f.season_id WHERE f.id = ?', id)
    return row ? { title: row.name, to: `/console/festival/${id}`, parent: { type: 'core.season', id: row.season_id } } : null
  },
}
