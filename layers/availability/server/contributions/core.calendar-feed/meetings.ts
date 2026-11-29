// Arranged meetings in each invitee's and the organiser's calendar feed (M6, C-70): the title and place
// only, never the notes or who else is asked (CF4). Not going or cancelled shows cancelled.
import { all } from '#kit'
import { accountScopeSql, notSetAsideSql } from '#kit/accounts'
import type { CalendarFeed, CalendarFeedEvent } from '#modules/core'

interface Row { id: string, title: string, starts_at: number, ends_at: number, place: string | null, state: string, updated_at: number, response: string | null }

const statusOf = (r: Row): CalendarFeedEvent['status'] =>
  r.state === 'cancelled' || r.response === 'not-going' ? 'cancelled' : r.response === 'pending' ? 'tentative' : 'confirmed'

export default {
  async events(accountId, from, to) {
    const rows = await all<Row>(`SELECT m.id, m.title, m.starts_at, m.ends_at, m.place, m.state, m.updated_at,
        (SELECT i.response FROM availability_meeting_invitees i WHERE i.meeting_id = m.id AND i.account_id IN (${accountScopeSql('?1')}) AND ${notSetAsideSql('availability_meeting_invitees', 'i.rowid')} LIMIT 1) AS response
      FROM availability_meetings m
      WHERE (m.arranged_by IN (${accountScopeSql('?1')}) OR m.id IN (SELECT i.meeting_id FROM availability_meeting_invitees i WHERE i.account_id IN (${accountScopeSql('?1')})))
        AND m.starts_at < ?2 AND m.ends_at > ?3 ORDER BY m.starts_at, m.id`, accountId, to, from) // not-policy: numbered parameters
    return rows.map(r => ({ key: r.id, startsAt: r.starts_at, endsAt: r.ends_at, title: r.title, location: r.place ?? undefined, status: statusOf(r), updatedAt: r.updated_at }))
  },
} satisfies CalendarFeed
