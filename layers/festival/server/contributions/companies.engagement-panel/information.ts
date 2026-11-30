// FE-26: the festival's days, the act's own slots, the visitor information and the map, on an engagement whose
// season is a festival that is not archived. Companies checks the viewer before this is read.
import { all, first } from '#kit'
import { daysOf } from '../../festivals'
import { mapOf } from '../../map'
import type { EngagementInformation } from '../../../shared/information'

interface Engagement { productionId: string | null, seasonId: string | null }
interface Found { id: string, state: string, info: string | null, slug: string, name: string }

const festivalOf = (seasonId: string | null) => seasonId
  ? first<Found>(`SELECT f.id, f.state, f.info, s.slug, s.name FROM festival_festivals f JOIN core_seasons s ON s.id = f.season_id
    WHERE f.season_id = ? AND f.state <> 'archived'`, seasonId)
  : Promise.resolve(null)

export default {
  label: 'festival.information.title',
  component: 'FestivalEngagementInformation',
  order: 10, // not-policy: its place among an engagement's panels
  appliesTo: async (e: Engagement) => (await festivalOf(e.seasonId)) !== null,
  async read(e: Engagement): Promise<EngagementInformation | null> {
    const f = await festivalOf(e.seasonId)
    if (!f) return null
    const [days, slots, map] = await Promise.all([
      daysOf(f.id),
      e.productionId
        ? all<{ id: string, startsAt: number, endsAt: number, space: string, cancelled: number }>(`SELECT p.id, p.starts_at AS startsAt, p.ends_at AS endsAt, s.name AS space, p.state = 'cancelled' AS cancelled
          FROM core_performances p JOIN core_spaces s ON s.id = p.space_id WHERE p.production_id = ? ORDER BY p.starts_at`, e.productionId)
        : [],
      mapOf(f.id),
    ])
    return {
      name: f.name,
      slug: f.slug,
      announced: f.state === 'announced',
      info: f.info,
      map: map ? { url: map.url, altText: map.altText } : null,
      days: days.map(d => ({ operatingDay: d.operatingDay, label: d.label })),
      slots: slots.map(s => ({ ...s, cancelled: Boolean(s.cancelled) })),
    }
  },
}
