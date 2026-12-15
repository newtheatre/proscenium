// An announced festival with no column shown draws every performance under "Other venues".
import { all } from '#kit'

export default {
  async check() {
    const rows = await all<{ name: string }>(`SELECT s.name FROM festival_festivals f JOIN core_seasons s ON s.id = f.season_id
      WHERE f.state = 'announced' AND NOT EXISTS (SELECT 1 FROM festival_columns c WHERE c.festival_id = f.id AND c.shown = 1) ORDER BY s.name`)
    if (!rows.length) return { state: 'ok', sentence: 'Every announced festival shows at least one timetable column.' }
    return { state: 'warning', sentence: `${rows.map(r => r.name).join(', ')} shows no timetable column, so every performance is under "Other venues".`, remedy: 'Choose its columns on its Festival page.' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string }> }
