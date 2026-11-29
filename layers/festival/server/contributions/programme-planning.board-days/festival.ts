// PP-29, FE-27: a festival season's board offers the festival's days inside the season, with their labels.
import { all } from '#kit'

export default {
  async daysFor(seasonId: string) {
    const rows = await all<{ day: string, label: string | null }>(`SELECT d.operating_day AS day, d.label FROM festival_days d
      JOIN festival_festivals f ON f.id = d.festival_id JOIN core_seasons s ON s.id = f.season_id
      WHERE f.season_id = ? AND f.state != 'archived' AND d.operating_day BETWEEN s.starts_on AND s.ends_on ORDER BY d.operating_day`, seasonId)
    return rows.length ? rows : null
  },
}
