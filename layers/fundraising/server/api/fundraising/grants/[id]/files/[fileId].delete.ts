// Removes a file from a grant application (FR-49); a checked one can be put back through the kit's restore route.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireGrant } from '../../../../../grants'
import { removeGrantFile } from '../../../../../grant-files'

export default defineRoute({
  ability: 'fundraising.grant.manage',
  record: event => ['fundraising.grant', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { record, unit }) => {
  const removed = await removeGrantFile(unit.view(), await requireGrant(record!.id), getRouterParam(event, 'fileId') ?? '')
  return { grantId: record!.id, ...removed }
})
