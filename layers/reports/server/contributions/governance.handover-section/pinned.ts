// Reports' part of a handover pack (REP-26): each report pinned to the post, run for the committee year
// handed over, as its headline totals and a link to the report for that year. Aggregates only.
import { pinnedTotals } from '../../pins'

export default {
  label: 'reports.handover.pinned',
  order: 40, // not-policy: its place among the sections
  async render({ postId, committeeYear }: { postId: string, committeeYear: { from: string, to: string } }) {
    const reports = await pinnedTotals(postId, committeeYear)
    if (!reports.length) return null
    const dates = `period=chosen&from=${committeeYear.from}&to=${committeeYear.to}`
    return {
      blocks: [
        ...reports.flatMap(r => r.rows.length ? [{ kind: 'figures' as const, rows: r.rows.map(row => ({ label: `${r.name}: ${row.label}`, value: row.value })) }] : []),
        { kind: 'links' as const, rows: reports.map(r => ({ label: r.name, href: `/console/reports/${r.id}?${dates}` })) },
      ],
    }
  },
}
