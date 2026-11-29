// C-70: published sessions a person has a place on or trains, titled by course only and placed by the
// space's public name. A waiting place is tentative and free; a cancelled session or place shows so.
import { all } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { CalendarFeed } from '#modules/core'

interface Row { id: string, status: string, startsAt: number, endsAt: number, updatedAt: number, course: string, space: string | null, venue: string | null, place: string | null, placeAt: number | null, trains: number }

// ?1 is the person. Their latest place wins over a cancelled one; trainers are the session's own, else the course's.
const SELECT = `SELECT s.id, s.status, s.starts_at AS startsAt, s.ends_at AS endsAt, s.updated_at AS updatedAt, c.title AS course, sp.name AS space, v.name AS venue,
  (SELECT p.state FROM training_session_places p WHERE p.session_id = s.id AND p.account_id IN (${accountScopeSql('?1')}) ORDER BY p.state = 'cancelled', p.updated_at DESC LIMIT 1) AS place,
  (SELECT max(p.updated_at) FROM training_session_places p WHERE p.session_id = s.id AND p.account_id IN (${accountScopeSql('?1')})) AS placeAt,
  (EXISTS (SELECT 1 FROM training_session_trainers t WHERE t.session_id = s.id AND t.account_id IN (${accountScopeSql('?1')}))
    OR (NOT EXISTS (SELECT 1 FROM training_session_trainers t WHERE t.session_id = s.id)
      AND EXISTS (SELECT 1 FROM training_course_trainers t WHERE t.course_id = s.course_id AND t.account_id IN (${accountScopeSql('?1')})))) AS trains
  FROM training_sessions s JOIN training_courses c ON c.id = s.course_id LEFT JOIN core_spaces sp ON sp.id = s.space_id LEFT JOIN core_venues v ON v.id = sp.venue_id
  WHERE s.status IN ('published', 'cancelled', 'completed') AND s.starts_at < ?2 AND s.ends_at > ?3`

const where = (r: Row) => !r.space ? undefined : r.space === r.venue || !r.venue ? r.space : `${r.space}, ${r.venue}`

function status(r: Row): 'confirmed' | 'tentative' | 'cancelled' {
  if (r.status === 'cancelled') return 'cancelled'
  if (r.trains) return 'confirmed'
  return r.place === 'cancelled' ? 'cancelled' : r.place === 'waiting' ? 'tentative' : 'confirmed'
}

export default {
  async events(accountId, from, to) {
    const rows = await all<Row>(`SELECT * FROM (${SELECT}) WHERE place IS NOT NULL OR trains ORDER BY startsAt, id`, accountId, to, from)
    return rows.map(r => ({
      key: r.id,
      startsAt: r.startsAt,
      endsAt: r.endsAt,
      title: `Training: ${r.course}`,
      location: where(r),
      status: status(r),
      transparent: !r.trains && r.place === 'waiting',
      updatedAt: Math.max(r.updatedAt, r.placeAt ?? 0),
    }))
  },
} satisfies CalendarFeed
