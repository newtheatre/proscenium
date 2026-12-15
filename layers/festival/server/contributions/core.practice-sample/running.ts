// Sample set festival.running (Practice mode, part 4): the practice season run as an announced
// festival on both its days, with a column for each space that has something on.
import { all, definePracticeSample } from '#kit'
import { columns, days, festivals } from '../../db/schema'

const COLOURS = ['#1d4ed8', '#b91c1c', '#047857', '#7c3aed', '#b45309'] // not-policy: practice column markers

export default definePracticeSample({
  after: ['core.busy-day'],
  async seed(unit, { startedAt, results }) {
    const seasonId = results.season!
    const [season] = await all<{ starts_on: string, ends_on: string }>('SELECT starts_on, ends_on FROM core_seasons WHERE id = ?', seasonId)
    const spaces = await all<{ space_id: string }>(`SELECT p.space_id FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id
      WHERE pr.season_id = ? GROUP BY p.space_id ORDER BY min(p.starts_at), p.space_id`, seasonId)
    const [festivalId] = unit.insertSet(festivals, [{ seasonId, state: 'announced', opens: 'with-plan', announcedAt: startedAt }])
    unit.insertSet(days, [...new Set([season!.starts_on, season!.ends_on])].map(operatingDay => ({ festivalId: festivalId!, operatingDay })))
    unit.insertSet(columns, spaces.map((s, i) => ({ festivalId: festivalId!, spaceId: s.space_id, colour: COLOURS[i % COLOURS.length]!, sort: i, shown: true })))
    return { festival: festivalId! }
  },
})
