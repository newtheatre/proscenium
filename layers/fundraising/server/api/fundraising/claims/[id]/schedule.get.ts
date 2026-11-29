// FR-26, C5: the schedule as CSV for HMRC's spreadsheet. Audited, rate-limited as an export, never stored.
import { getRouterParam, setResponseHeader } from 'h3'
import { defineRoute, refuse } from '#kit'
import { requireClaim } from '../../../../claims'
import { scheduleCsv, scheduleOf } from '../../../../schedule'

export default defineRoute({ ability: 'fundraising.claim.prepare', record: event => ['fundraising.claim', getRouterParam(event, 'id')], rateLimit: 'export' }, async (event, { record, unit }) => {
  const claim = await requireClaim(record!.id)
  if (claim.state === 'draft' || claim.state === 'cancelled') refuse('fundraising.claim.not-ready', 'Make the claim ready before downloading its schedule.', { status: 409 }) // not-policy: HTTP status
  const schedule = await scheduleOf(claim.id)
  unit.audit({ action: 'export', ability: 'fundraising.claim.prepare', record: ['fundraising.claim', claim.id], detail: { rows: schedule.rows.length } })
  setResponseHeader(event, 'content-type', 'text/csv; charset=utf-8')
  setResponseHeader(event, 'content-disposition', `attachment; filename="gift-aid-claim-${claim.number}.csv"`)
  return scheduleCsv(schedule)
})
