// The console home card's count: training records held now that lapse within K5's first lapsing window.
import { first, nowMs } from '#kit'
import { LAPSING_WITHIN } from '../../../shared/lists'

const DAY = 86_400_000 // not-policy: a day in milliseconds

export default {
  async value() {
    const at = nowMs()
    const row = await first<{ n: number }>(
      'SELECT count(*) AS n FROM training_records WHERE status = \'awarded\' AND expires_at >= ?1 AND expires_at < ?2',
      at, at + Number(LAPSING_WITHIN[0]) * DAY)
    return row?.n ?? 0
  },
}
