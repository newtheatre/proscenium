// C-70: a body's meetings in the feed of everyone sent the agenda or sitting on the body, from the
// moment the agenda goes out. Shown free once the person has sent apologies.
import type { CalendarFeed } from '#modules/core'
import { feedRows, feedTitle } from '../../meetings/calendar'
import { whereInWords } from '../../meetings/words'

export default {
  async events(accountId, from, to) {
    const rows = await feedRows(accountId, from, to)
    return Promise.all(rows.map(async r => ({
      key: r.id,
      startsAt: r.startsAt,
      endsAt: r.endsAt,
      title: feedTitle(r),
      location: await whereInWords(r) ?? undefined,
      status: r.state === 'cancelled' ? 'cancelled' as const : 'confirmed' as const,
      transparent: r.status === 'apologies',
      updatedAt: r.updatedAt,
    })))
  },
} satisfies CalendarFeed
