// Marks a report sent, with the day, or waived, with a reason (GR6).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireGrant } from '../../../../../grants'
import { reportStep, requireReport, settleReport } from '../../../../../grant-reports'

export default defineRoute({
  ability: 'fundraising.grant.manage',
  record: event => ['fundraising.grant', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: reportStep,
}, async (event, { actor, input, record, unit }) => {
  const grant = await requireGrant(record!.id)
  await settleReport(unit.view(), actor, [grant, await requireReport(grant, getRouterParam(event, 'reportId') ?? '')], input)
  return { grantId: grant.id }
})
