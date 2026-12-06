// Every version of an engagement's settlement (CO-30 to CO-34), for finance and for the company's contacts.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute, isEnabled, refuse } from '#kit'
import { settlementVersions } from '../../../../settlement-flow'
import { requireEngagement } from '../../../../engagements'
import { settlementNotes } from '../../../../views'
import type { SettlementPage } from '../../../../../shared/views'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }): Promise<SettlementPage> => {
  const record = ['companies.engagement', getRouterParam(event, 'id', { decode: true }) ?? ''] as const
  const [view, own, prepare, answer] = await Promise.all((['companies.settlement.view', 'companies.engagement.view-own', 'companies.settlement.prepare', 'companies.settlement.answer'] as const)
    .map(a => can(actor, a, record).then(d => !!d.allowed)))
  if (!view && !own) refuse('core.access.denied', 'You cannot see this engagement\'s settlement.', { status: 403 })
  const versions = await settlementVersions(record[1], { staff: !!view })
  const engagement = await requireEngagement(record[1])
  const notes = await settlementNotes({ id: engagement.id, companyId: engagement.companyId, productionId: engagement.productionId })
  const live = (state: string) => !['superseded', 'void'].includes(state)
  return {
    versions: await Promise.all(versions.map(async v => ({
      ...v,
      canApprove: live(v.state) && !!(await can(actor, 'companies.settlement.approve', ['companies.settlement', v.id])).allowed,
      canRecordPayment: v.state === 'approved' && !!(await can(actor, 'companies.settlement.record-payment', ['companies.settlement', v.id])).allowed,
    }))),
    canPrepare: !!prepare,
    canAnswer: !!answer,
    invoicing: await isEnabled('invoicing'),
    notes: notes.map(n => ({ ...n, link: view ? n.link : null })),
  }
})
