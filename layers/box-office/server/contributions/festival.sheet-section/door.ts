// BO-74, the sheet half: the door's figures for each performance in a space on a festival day, from
// the tickets scanned and the door counter, never added together.
import { all, theatreTimeZone } from '#kit'
import { headcountFor } from '../../headcount'

export default {
  label: 'box-office.sheet.door',
  columns: ['box-office.sheet.time', 'box-office.sheet.event', 'box-office.sheet.admitted', 'box-office.sheet.walk-ups', 'box-office.sheet.inside'],
  ability: 'box-office.ticket.admit',
  order: 20, // not-policy: its place among the sheet's sections
  async rows(spaceId: string, operatingDay: string) {
    const performances = await all<{ id: string, starts_at: number, title: string }>(`SELECT p.id, p.starts_at, pr.title FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id
      WHERE p.space_id = ? AND p.operating_day = ? AND p.state IN ('scheduled', 'completed') ORDER BY p.starts_at, p.id`, spaceId, operatingDay)
    const counts = await headcountFor(performances.map(p => p.id))
    const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: await theatreTimeZone() }) // not-policy: a sheet's 24-hour clock
    return performances.map((p) => {
      const c = counts[p.id]!
      return [clock.format(p.starts_at), p.title, c.admitted, c.walkUps, c.capacity ? `${c.inside} of ${c.capacity}` : c.inside]
    })
  },
}
