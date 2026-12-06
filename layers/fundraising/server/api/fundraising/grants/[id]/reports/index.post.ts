// Adds a report the funder asked for to an award (GR6).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireGrant } from '../../../../../grants'
import { addReport, reportFields } from '../../../../../grant-reports'

export default defineRoute({
  ability: 'fundraising.grant.manage',
  record: event => ['fundraising.grant', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: reportFields,
}, async (_event, { input, record, unit }) => ({ reportId: addReport(unit.view(), await requireGrant(record!.id), input) }))
