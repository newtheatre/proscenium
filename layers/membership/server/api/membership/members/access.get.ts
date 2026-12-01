// What the members list may offer this person: the export, for holders of membership.membership.export,
// and the custom fields kept about members as columns, for those who may read them (MEM-26).
import { can, defineRoute } from '#kit'
import { memberFieldColumns } from '../../../members'

export default defineRoute({ ability: 'membership.membership.view', rateLimit: 'default' }, async (_event, { actor }) => ({
  canExport: (await can(actor, 'membership.membership.export')).allowed,
  fieldColumns: await memberFieldColumns(actor),
}))
