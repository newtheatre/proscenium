// M6: an arranged meeting about a production on that production's schedule, title and time only.
// The meeting's page is for its invitees and organiser, so the entry opens nothing.
import { all } from '#kit'
import { dayBounds } from '#modules/core'

export default {
  label: 'availability.schedule-entry.meetings',
  ability: 'productions.task.view',
  async read(productionId: string, from: string, to: string) {
    const [start, end] = [(await dayBounds(from)).start, (await dayBounds(to)).end]
    const rows = await all<{ title: string, starts_at: number, ends_at: number }>(
      'SELECT title, starts_at, ends_at FROM availability_meetings WHERE context_ref = ? AND state = \'arranged\' AND starts_at >= ? AND starts_at < ? ORDER BY starts_at, id',
      `productions.production:${productionId}`, start, end)
    return rows.map(r => ({ at: r.starts_at, endsAt: r.ends_at, title: r.title, kind: 'meeting' }))
  },
}
