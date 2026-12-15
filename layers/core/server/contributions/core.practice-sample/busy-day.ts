// Sample set core.busy-day (Practice mode, part 4): a published season of today and tomorrow with
// something on in up to five spaces at once, timed and drop-in, for screens that watch several
// spaces together. The theatre's own spaces serve first; practice ones stand in at tonight's venue.
import { all, definePracticeSample, first, refuse, TIME_ZONE_REMEDY, wordsFrom, type UnitView } from '#kit'
import { dayRule, operatingDayAt } from '../../calendar'
import { performances, productions, seasons, spaces } from '../../db/domain'
import en from '../../../i18n/en-GB.json'

const t = wordsFrom(en)
const MINUTE = 60_000 // not-policy: a minute in milliseconds
const DAY = 24 * 60 * MINUTE // not-policy: a day in milliseconds
const SPACES = 5 // not-policy: the practice festival's five columns
const CAPACITIES = [80, 60, 120, 40, 50] // not-policy: practice capacities, so each space fills differently

type Place = { venueId: string, spaceId: string }

/** Tonight's space first, then the theatre's other spaces, then practice spaces at tonight's venue. */
async function placesFor(unit: UnitView, tonightId: string): Promise<Place[]> {
  const tonight = await first<{ venue_id: string, space_id: string, kind_term_id: string }>(`SELECT p.venue_id, p.space_id, s.kind_term_id FROM core_performances p
    JOIN core_spaces s ON s.id = p.space_id WHERE p.id = ?`, tonightId)
  if (!tonight) refuse('core.not-found', 'Tonight\'s practice performance is missing.', { status: 409 })
  const others = await all<{ venue_id: string, space_id: string }>(`SELECT s.venue_id, s.id AS space_id FROM core_spaces s JOIN core_venues v ON v.id = s.venue_id
    WHERE v.state = 'active' AND s.state = 'active' AND s.performable = 1 AND s.id != ? ORDER BY v.name, s.sort LIMIT ?`, tonight!.space_id, SPACES - 1)
  const places: Place[] = [{ venueId: tonight!.venue_id, spaceId: tonight!.space_id }, ...others.map(o => ({ venueId: o.venue_id, spaceId: o.space_id }))]
  const names = t('core.practice.busy-day.spaces').split(', ').slice(0, SPACES - places.length)
  const made = unit.insertSet(spaces, names.map((name, i) => ({ venueId: tonight!.venue_id, slug: `practice-space-${i + 1}`, name, kindTermId: tonight!.kind_term_id })))
  return [...places, ...made.map(spaceId => ({ venueId: tonight!.venue_id, spaceId: spaceId! }))]
}

export default definePracticeSample({
  after: ['core.tonight'],
  async seed(unit, { startedAt, results }) {
    const rule = await dayRule() ?? refuse('core.locale.time-zone-unset', "The theatre's time zone has not been set yet.", { status: 409, remedy: TIME_ZONE_REMEDY })
    const places = await placesFor(unit, results.tonight!)
    const [seasonId] = unit.insertSet(seasons, [{ slug: 'practice-season', name: t('core.practice.busy-day.season'), startsOn: operatingDayAt(startedAt, rule), endsOn: operatingDayAt(startedAt + DAY, rule), state: 'published' }])
    const titles = t('core.practice.busy-day.titles').split(', ')
    const shows = unit.insertSet(productions, places.map((_, i) => ({ slug: `practice-show-${i + 1}`, title: titles[i] ?? titles[0]!, kind: 'visiting' as const, seasonId: seasonId!, creditsPublic: false, state: 'published' as const, firstStartsAt: startedAt - 2 * 60 * MINUTE, lastEndsAt: startedAt + DAY + 4 * 60 * MINUTE }))) // not-policy: the sample's spread of times
    const dropIn = places.length - 1
    type Shape = 'timed' | 'drop-in'
    // Each timed space has one on now and one next, today and tomorrow; the last space is open all afternoon.
    const rows = places.flatMap((place, i) => [0, DAY].flatMap((shift) => {
      const base = { productionId: shows[i]!, venueId: place.venueId, spaceId: place.spaceId, capacity: CAPACITIES[i] ?? null, state: 'scheduled' as const }
      const at = (from: number, until: number) => ({ ...base, startsAt: startedAt + shift + from * MINUTE, endsAt: startedAt + shift + until * MINUTE, operatingDay: operatingDayAt(startedAt + shift + from * MINUTE, rule) })
      if (i === dropIn) return [{ ...at(-120, 240), shape: 'drop-in' as Shape }] // not-policy: open two hours ago, for four more
      return [{ ...at(-30, 30), shape: 'timed' as Shape }, { ...at(60, 120), shape: 'timed' as Shape }] // not-policy: half an hour in, then the next an hour from now
    }))
    unit.insertSet(performances, rows)
    return { season: seasonId!, busy: places[0]!.spaceId }
  },
})
