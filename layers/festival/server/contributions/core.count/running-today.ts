// The console's "on today" card shows while an announced festival has today as one of its days (TT-5).
import { first, today } from '#kit'

export default {
  async value() {
    const row = await first<{ n: number }>(`SELECT count(*) AS n FROM festival_festivals f WHERE f.state = 'announced'
      AND EXISTS (SELECT 1 FROM festival_days d WHERE d.festival_id = f.id AND d.operating_day = ?)`, await today())
    return row?.n ?? 0
  },
}
