// Removes a report added by mistake, while it is still due.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireGrant } from '../../../../../grants'
import { removeReport, requireReport } from '../../../../../grant-reports'

export default defineRoute({
  ability: 'fundraising.grant.manage',
  record: event => ['fundraising.grant', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { record, unit }) => {
  const grant = await requireGrant(record!.id)
  removeReport(unit.view(), grant, await requireReport(grant, getRouterParam(event, 'reportId') ?? ''))
  return { grantId: grant.id }
})
