// CO-35: an engagement's deposit and the steps open to this person (M2, M3).
import { getRouterParam } from 'h3'
import { can, defineRoute } from '#kit'
import { depositView } from '../../../../deposits'
import type { DepositView } from '../../../../../shared/views'

export default defineRoute({
  ability: 'companies.settlement.view',
  record: event => ['companies.engagement', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }): Promise<DepositView> => depositView(record!.id, !!(await can(actor, 'companies.deposit.manage', ['companies.engagement', record!.id])).allowed))
