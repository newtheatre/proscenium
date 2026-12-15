// FS-6: core announces nothing when a season's dates change, so a festival day may fall outside them.
// The timetable leaves such a day out; this names it.
import { all } from '#kit'

export default {
  async check() {
    const rows = await all<{ name: string, day: string }>(`SELECT s.name, d.operating_day AS day FROM festival_days d
      JOIN festival_festivals f ON f.id = d.festival_id JOIN core_seasons s ON s.id = f.season_id
      WHERE f.state <> 'archived' AND (d.operating_day < s.starts_on OR d.operating_day > s.ends_on) ORDER BY s.name, d.operating_day`)
    if (!rows.length) return { state: 'ok', sentence: 'Every festival day is inside its season\'s dates.' }
    const list = rows.map(r => `${r.name}, ${r.day}`).join('; ')
    return { state: 'warning', sentence: `Festival days outside their season's dates are left off the timetable: ${list}.`, remedy: 'Change the festival\'s days or the season\'s dates in Festivals.' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string }> }
