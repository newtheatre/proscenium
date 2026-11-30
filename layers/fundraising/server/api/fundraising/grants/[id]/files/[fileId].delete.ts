// Removes a file from a grant application (FR-49).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireGrant } from '../../../../../grants'
import { removeGrantFile } from '../../../../../grant-files'

export default defineRoute({
  ability: 'fundraising.grant.manage',
  record: event => ['fundraising.grant', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { record, unit }) => {
  await removeGrantFile(unit.view(), await requireGrant(record!.id), getRouterParam(event, 'fileId', { decode: true }) ?? '')
  return { grantId: record!.id }
})
