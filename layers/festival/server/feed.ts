// The festival's public calendar feed (PL-9, FE-17): every performance on its days, cancelled ones
// as cancelled, for an announced festival only. No token and nothing personal.
import { all, first, refuse, type UnitView } from '#kit'
import { siteMarker } from '#modules/core'
import { icsFile, type IcsEvent } from '#modules/calendar-feed'

interface Row { id: string, startsAt: number, endsAt: number, title: string, space: string, venue: string, state: string, dropIn: number }

export async function festivalFeed(unit: UnitView, slug: string): Promise<string> {
  const f = await first<{ id: string, seasonId: string, name: string, startsOn: string, endsOn: string }>(`SELECT f.id, f.season_id AS seasonId, s.name, s.starts_on AS startsOn, s.ends_on AS endsOn
    FROM festival_festivals f JOIN core_seasons s ON s.id = f.season_id WHERE s.slug = ? AND f.state = 'announced'`, slug)
  if (!f) refuse('core.not-found', 'There is nothing here.', { status: 404 })
  // FS-6: only the festival's days inside its season, as the timetable shows them.
  const rows = await all<Row>(`SELECT p.id, p.starts_at AS startsAt, p.ends_at AS endsAt, pr.title, s.name AS space, v.name AS venue, p.state, p.shape = 'drop-in' AS dropIn
    FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id JOIN core_spaces s ON s.id = p.space_id JOIN core_venues v ON v.id = p.venue_id
    WHERE pr.season_id = ?1 AND pr.state IN ('published', 'cancelled') AND pr.listed = 1 AND p.state IN ('scheduled', 'completed', 'cancelled')
      AND p.operating_day IN (SELECT d.operating_day FROM festival_days d WHERE d.festival_id = ?2 AND d.operating_day BETWEEN ?3 AND ?4)
    ORDER BY p.starts_at, p.id`, f!.seasonId, f!.id, f!.startsOn, f!.endsOn)
  const marker = await siteMarker(unit)
  const events: IcsEvent[] = rows.map(r => ({
    uid: `festival.${f!.id}.${r.id}@${marker}`,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    title: r.title,
    location: r.space === r.venue ? r.venue : `${r.space}, ${r.venue}`,
    status: r.state === 'cancelled' ? 'cancelled' : 'confirmed',
    transparent: !!r.dropIn,
  }))
  return icsFile(f!.name, events)
}
