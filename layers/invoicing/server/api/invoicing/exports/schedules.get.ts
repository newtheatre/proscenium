// The scheduled exports (S8, IE-30): each with its next date and the address it goes to.
import { can, defineRoute } from '#kit'
import { listSchedules } from '../../../schedules'

export default defineRoute({
  ability: 'invoicing.export.take',
  rateLimit: 'default',
}, async (_event, { actor }) => ({ schedules: await listSchedules(), canManage: (await can(actor, 'invoicing.export.manage')).allowed }))
