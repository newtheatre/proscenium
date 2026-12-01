// One item (S2, INV-16): what it is, where it is, whether it is safe to lend, and its history.
import { getRouterParam } from 'h3'
import { can, defineRoute } from '#kit'
import { itemDisposal } from '../../../../disposal-reading'
import { itemFaults } from '../../../../fault-reading'
import { itemInspections } from '../../../../inspection-reading'
import { dueWindow, itemDetail } from '../../../../reading'
import { itemFiles } from '../../../../item-files'
import type { ItemPage } from '../../../../../shared/items'

export default defineRoute({
  ability: 'inventory.item.view',
  record: event => ['inventory.item', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (event, { actor }) => {
  const id = getRouterParam(event, 'id')!
  const editable = (await can(actor, 'inventory.item.edit', ['inventory.item', id])).allowed
  const inspecting = (await can(actor, 'inventory.inspection.record', ['inventory.item', id])).allowed
  const item = await itemDetail(id, editable || (await can(actor, 'inventory.item.export', ['inventory.item', id])).allowed)
  const reporting = (await can(actor, 'inventory.fault.report')).allowed
  const managing = (await can(actor, 'inventory.fault.manage', ['inventory.item', id])).allowed
  return { item, editable, inspecting, inspections: await itemInspections(id), reporting, managing, faults: await itemFaults(id), disposal: await itemDisposal(id, actor), files: await itemFiles(id), ...await dueWindow() } satisfies ItemPage
})
