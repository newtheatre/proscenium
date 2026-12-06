// One item (S2, INV-16): what it is, where it is, whether it is safe to lend, and its history.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { itemDisposal } from '../../../../disposal-reading'
import { itemFaults } from '../../../../fault-reading'
import { itemInspections } from '../../../../inspection-reading'
import { dueWindow, itemDetail } from '../../../../reading'
import { itemFiles } from '../../../../item-files'
import { itemLoan } from '../../../../loan-reading'
import type { ItemPage } from '../../../../../shared/items'

export default defineRoute({
  ability: 'inventory.item.view',
  record: event => ['inventory.item', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event, { actor, unit }) => {
  const id = getRouterParam(event, 'id', { decode: true })!
  const editable = (await can(actor, 'inventory.item.edit', ['inventory.item', id])).allowed
  const inspecting = (await can(actor, 'inventory.inspection.record', ['inventory.item', id])).allowed
  const item = await itemDetail(id, editable || (await can(actor, 'inventory.item.export', ['inventory.item', id])).allowed)
  const reporting = (await can(actor, 'inventory.fault.report')).allowed
  const managing = (await can(actor, 'inventory.fault.manage', ['inventory.item', id])).allowed
  const out = item.onLoan ? await itemLoan(id) : null
  const loan = out && (await can(actor, 'inventory.loan.view', ['inventory.loan', out.id])).allowed ? out : null
  // Naming the borrower reads the loan, audited as the loan page is.
  if (loan) unit.audit({ action: 'read', record: ['inventory.loan', loan.id] })
  const issuing = (await can(actor, 'inventory.loan.issue', ['inventory.item', id])).allowed
  const lending = (await can(actor, 'inventory.loan.approve', ['inventory.department', item.departmentId])).allowed
  return { item, editable, loan, issuing, lending, inspecting, inspections: await itemInspections(id), reporting, managing, faults: await itemFaults(id), disposal: await itemDisposal(id, actor), files: await itemFiles(id), ...await dueWindow() } satisfies ItemPage
})
