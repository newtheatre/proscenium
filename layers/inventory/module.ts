// Inventory (module `inventory`): the theatre's props, costume, set and technical kit, where each
// thing is, who has it, whether it is safe, and when it leaves (docs/specs/inventory). Staff read
// "Inventory"; members read "Borrow kit". This file grows with the build.
import { z } from 'zod'
import { ability, defineAbilities, defineModule, defineRecords, defineSettings, event, point, setting, task } from '#kit'
import { notificationTypes } from './notifications'
import { DISPOSAL_METHODS } from './shared/states'
import { tables } from './server/db/schema'

const change = 'inventory.settings.manage'
const loan = z.object({ loanId: z.string(), departmentId: z.string() })
const item = z.object({ itemId: z.string() })

export default defineModule({
  id: 'inventory',
  manifest: 1,
  since: '0.5.0',
  stability: 'experimental',
  uses: ['spaces', 'companies'],

  // Part 6. One theatre, one policy: nothing here varies by department.
  settings: defineSettings('inventory', {
    'loans.default-length': setting.duration({ default: '14d', min: '1d', max: '365d', units: ['week', 'day'], change, audience: 'signed-in' }),
    'loans.max-length': setting.duration({ default: '120d', min: '1d', max: '365d', units: ['week', 'day'], change, audience: 'signed-in' }),
    'loans.production-grace': setting.duration({ default: '7d', min: '0d', max: '60d', units: ['week', 'day'], change, audience: 'staff' }),
    'loans.remind-before': setting.duration({ default: '2d', min: '0d', max: '14d', units: ['day'], change, audience: 'staff' }),
    'loans.overdue-every': setting.duration({ default: '3d', min: '1d', max: '30d', units: ['day'], change, audience: 'staff' }),
    // Shortening it lets the next sweep erase borrowers' details that would have been kept.
    'loans.keep-for': setting.duration({ default: '2y', min: '90d', max: '7y', units: ['year', 'month', 'week', 'day'], change, audience: 'staff', onChange: 'confirm' }),
    'inspections.remind-before': setting.duration({ default: '30d', min: '1d', max: '90d', units: ['week', 'day'], change, audience: 'staff' }),
    'inspections.first-due': setting.choice({ default: 'on-adding', options: ['on-adding', 'after-interval'], change, audience: 'staff' }),
    'faults.keep-for': setting.duration({ default: '2y', min: '90d', max: '7y', units: ['year', 'month', 'week', 'day'], change, audience: 'staff', onChange: 'confirm' }),
    'disposals.approve-above': setting.money({ default: 0, min: 0, max: 1000000, change, audience: 'staff', onChange: 'reason' }),
    'catalogue.members-browse': setting.boolean({ default: true, change, audience: 'signed-in' }),
    'labels.size': setting.choice({ default: 'small', options: ['small', 'large'], change, audience: 'staff' }),
    'hired-in.remind-before': setting.duration({ default: '7d', min: '1d', max: '60d', units: ['week', 'day'], change, audience: 'staff' }),
  }),

  // A grant on a kit department reaches its categories, items, faults, disposals and loans.
  records: defineRecords('inventory', {
    'department': { table: 'inventory_departments' },
    'category': { table: 'inventory_categories', parent: 'inventory.department' },
    'item': { table: 'inventory_items', parent: 'inventory.category' },
    'location': { table: 'inventory_locations', parent: 'core.venue' },
    'loan': { table: 'inventory_loans', parent: 'inventory.department', owner: 'responsible_account_id' },
    'inspection-kind': { table: 'inventory_inspection_kinds' },
    'inspection': { table: 'inventory_inspections', parent: 'inventory.item' },
    'fault': { table: 'inventory_faults', parent: 'inventory.item' },
    'disposal': { table: 'inventory_disposals', parent: 'inventory.item', owner: 'proposed_by' },
  }),

  // Each ability is declared with the first route that needs it (part 6 lists all sixteen).
  abilities: defineAbilities('inventory', {
    'settings.manage': ability({ risk: 'privileged' }),
    'setup.manage': ability({ risk: 'privileged' }),
    'item.view': ability({ on: 'inventory.department' }),
    'item.edit': ability({ on: 'inventory.department', implies: ['item.view'] }),
    // The insurance schedule, values and owners included (I9, INV-42).
    'item.export': ability({ on: 'inventory.department', implies: ['item.view'] }),
    // The borrower sees their own loan; nobody approves their own (L4).
    'loan.view': ability({ on: 'inventory.loan', risk: 'privileged', fresh: false, audit: 'read', owner: 'grants', implies: ['item.view'] }),
    'loan.approve': ability({ on: 'inventory.loan', owner: 'refuses', implies: ['loan.view'] }),
    'catalogue.browse': ability(),
    'loan.request': ability({ implies: ['catalogue.browse'] }),
    'pull-list.edit': ability({ on: 'core.production', implies: ['catalogue.browse'] }),
    'loan.issue': ability({ on: 'inventory.department', implies: ['loan.view'] }),
    'requirement.override': ability({ on: 'inventory.department', risk: 'privileged', implies: ['loan.issue'] }),
    'inspection.record': ability({ on: 'inventory.department', implies: ['item.view'] }),
    'fault.report': ability(),
    'fault.manage': ability({ on: 'inventory.department', implies: ['fault.report', 'item.view'] }),
    // Nobody approves their own proposal (D2); the theatre's Owners stand above that.
    'disposal.approve': ability({ on: 'inventory.disposal', risk: 'privileged', owner: 'refuses', implies: ['item.view'] }),
  }),

  tables,

  points: {
    // INV-41: other modules' uses of an item, such as room bookings, that a loan must not overlap.
    'inventory.diary': point({ kind: 'code', contract: 'diary' }),
  },

  tasks: {
    // Loans due back soon or overdue, and hired-in kit going back to its owner (R1, R3, R4).
    'inventory.remind-loans': task({ dailyAt: '09:00' }),
    // Erases borrowers' details and fault notes past their periods (R5).
    'inventory.sweep-retention': task({ dailyAt: '04:40' }),
    // Each department's inspectors hear what is overdue and what falls due soon (R2).
    'inventory.remind-inspections': task({ weeklyOn: { day: 'monday', at: '09:00' } }),
  },

  contributes: {
    'core.notification-type': notificationTypes,
    // CO-44: a production loan's hire fee, charged on its company's settlement.
    'companies.settlement-charge': [{ id: 'inventory.kit-hire', file: 'kit-hire' }],
    // Set-up screens are Admin tabs of the module (S10); tags are its Lists tab.
    'core.navigation-area': [
      { id: 'inventory.loans', group: 'inventory', icon: 'i-lucide-hand-helping', order: 20 },
      { id: 'inventory.upkeep', group: 'inventory', icon: 'i-lucide-wrench', order: 40 },
    ],
    'core.navigation': [
      { id: 'inventory.items', menu: 'console', group: 'inventory', section: 'everyday', to: '/console/inventory', match: '/console/inventory', icon: 'i-lucide-package-search', ability: 'inventory.item.view', order: 10 },
      { id: 'inventory.loans', menu: 'console', area: 'inventory.loans', group: 'inventory', section: 'everyday', to: '/console/inventory/loans', match: '/console/inventory/loans', icon: 'i-lucide-hand-helping', ability: 'inventory.loan.view', order: 20, count: 'inventory.loans-requested' },
      // One loan's page also opens for whoever edits its production's pull lists (S5, S15).
      { id: 'inventory.loan', menu: 'console', group: 'inventory', section: 'everyday', to: '/console/inventory/loans', match: '/console/inventory/loans/', icon: 'i-lucide-hand-helping', ability: ['inventory.loan.view', 'inventory.pull-list.edit'], unlisted: true },
      { id: 'inventory.desk', menu: 'console', area: 'inventory.loans', group: 'inventory', section: 'everyday', to: '/console/inventory/desk', match: '/console/inventory/desk', icon: 'i-lucide-scan-barcode', ability: 'inventory.loan.issue', order: 30, count: 'inventory.loans-overdue' },
      { id: 'inventory.inspections', menu: 'console', area: 'inventory.upkeep', group: 'inventory', section: 'everyday', to: '/console/inventory/inspections', match: '/console/inventory/inspections', icon: 'i-lucide-clipboard-check', ability: 'inventory.inspection.record', order: 40, count: 'inventory.inspections-overdue' },
      { id: 'inventory.faults', menu: 'console', area: 'inventory.upkeep', group: 'inventory', section: 'everyday', to: '/console/inventory/faults', match: '/console/inventory/faults', icon: 'i-lucide-triangle-alert', ability: 'inventory.fault.manage', order: 50 },
      { id: 'inventory.disposals', menu: 'console', area: 'inventory.upkeep', group: 'inventory', section: 'everyday', to: '/console/inventory/disposals', match: '/console/inventory/disposals', icon: 'i-lucide-archive-x', ability: 'inventory.disposal.approve', order: 60 },
      // Anyone who may report reaches the form, from the item page, a show report or the quick action (S8).
      { id: 'inventory.fault-new', menu: 'console', group: 'inventory', section: 'everyday', to: '/console/inventory/faults/new', match: '/console/inventory/faults/new', icon: 'i-lucide-triangle-alert', ability: 'inventory.fault.report', unlisted: true },
      { id: 'inventory.borrow', menu: 'members', to: '/members/kit', match: '/members/kit', icon: 'i-lucide-hand-helping', ability: 'inventory.loan.request', order: 60 },
      { id: 'inventory.departments', menu: 'admin', group: 'modules', to: '/admin/modules/inventory/departments', icon: 'i-lucide-boxes', ability: 'inventory.setup.manage', order: 80 },
      { id: 'inventory.locations', menu: 'admin', group: 'modules', to: '/admin/modules/inventory/locations', icon: 'i-lucide-warehouse', ability: 'inventory.setup.manage', order: 81 },
      { id: 'inventory.inspection-kinds', menu: 'admin', group: 'modules', to: '/admin/modules/inventory/inspection-kinds', icon: 'i-lucide-clipboard-check', ability: 'inventory.setup.manage', order: 82 },
    ],
    // Nothing can be added until there is a department to own it and a store to keep it in.
    'core.setup-step': [{ id: 'inventory.departments', file: 'departments' }, { id: 'inventory.locations', file: 'locations' }],
    // A production's pull lists and loans (S15), agreed with Productions.
    'core.record-tab': [{ id: 'inventory.production', record: 'core.production', ability: ['inventory.pull-list.edit', 'inventory.loan.view'], component: 'InventoryProductionKit', order: 30 }],
    'core.record-fact': [{ id: 'inventory.production', record: 'core.production', ability: ['inventory.pull-list.edit', 'inventory.loan.view'], component: 'InventoryProductionKitFact', order: 30 }],
    'core.vocabulary': [{ id: 'inventory.tag', label: 'Kit tags', description: 'Free tags for finding kit, such as a period, a colour or a size.', ordering: 'alphabetical' as const, terms: [] }],
    'core.record-resolver': [
      { id: 'inventory.department', file: 'department' },
      { id: 'inventory.category', file: 'category' },
      { id: 'inventory.location', file: 'location' },
      { id: 'inventory.inspection-kind', file: 'inspection-kind' },
      { id: 'inventory.inspection', file: 'inspection' },
      { id: 'inventory.item', file: 'item' },
      { id: 'inventory.loan', file: 'loan' },
      { id: 'inventory.fault', file: 'fault' },
      { id: 'inventory.disposal', file: 'disposal' },
    ],
    // Counts beside the console entries and on the home cards (part 5, S16).
    'core.count': ['loans-requested', 'loans-overdue', 'inspections-overdue', 'inspections-soon'].map(file => ({ id: `inventory.${file}`, file })),
    'core.home-card': [
      { id: 'inventory.overdue-kit', home: 'console', ability: 'inventory.loan.issue', component: 'InventoryOverdueCard', urgency: 'today', count: 'inventory.loans-overdue' },
      { id: 'inventory.loan-requests', home: 'console', ability: 'inventory.loan.approve', component: 'InventoryRequestsCard', urgency: 'today', count: 'inventory.loans-requested' },
      { id: 'inventory.inspections-due', home: 'console', ability: 'inventory.inspection.record', component: 'InventoryInspectionsCard', urgency: 'info', count: 'inventory.inspections-soon' },
    ],
    // Five figures for Reports (INV-43): aggregates only.
    'core.measure': ['items', 'inspections-due', 'inspections-overdue', 'inspections-done', 'loans-out'].map(file => ({ id: `inventory.${file}`, file })),
    'core.quick-action': [
      { id: 'inventory.report-fault', to: '/console/inventory/faults/new', icon: 'i-lucide-triangle-alert', ability: 'inventory.fault.report', keywords: 'inventory.quick-actions.report-fault.keywords', order: 60 },
      // The desk is where kit goes out and comes back, so whoever works it starts there from home (S6).
      { id: 'inventory.desk', to: '/console/inventory/desk', icon: 'i-lucide-scan-barcode', ability: 'inventory.loan.issue', keywords: 'inventory.quick-actions.desk.keywords', order: 61 },
    ],
    // Photos of the damage go with the fault's words (R5), seen only by its department.
    // A certificate, where the kind asks for one (N5, INV-33): seen by whoever sees the item's department.
    'core.file-slot': [{ id: 'inventory.inspection-certificate', owner: 'inventory.inspection', ability: 'inventory.inspection.record', accepts: ['pdf' as const, 'png' as const, 'jpeg' as const, 'webp' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'internal' as const, clean: true }, { id: 'inventory.fault-photo', owner: 'inventory.fault', ability: 'inventory.fault.report', many: true, accepts: ['png' as const, 'jpeg' as const, 'webp' as const], limit: 'core.files.image-limit', access: 'record' as const, textClass: 'internal' as const, clean: true },
      // INV-10: an item's photos and its manuals or receipts, uploaded through Inventory's own route so their counts hold.
      { id: 'inventory.item-photo', owner: 'inventory.item', ability: 'inventory.item.edit', many: true, accepts: ['png' as const, 'jpeg' as const, 'webp' as const], limit: 'core.files.image-limit', access: 'record' as const, textClass: 'personal' as const, clean: true },
      { id: 'inventory.item-document', owner: 'inventory.item', ability: 'inventory.item.edit', many: true, accepts: ['pdf' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'personal' as const, clean: true }],
    'core.file-access': [{ id: 'inventory.fault', file: 'fault' }, { id: 'inventory.inspection', file: 'inspection' }, { id: 'inventory.item', file: 'item' }],
    // B2, INV-40: an item made bookable in Spaces is described, and kept free of loans, from here.
    'spaces.resource-origin': [{ id: 'inventory.item', file: 'item' }],
  },

  events: {
    announces: {
      'inventory.loan.requested': event({ version: 1, payload: loan, internal: true }),
      'inventory.loan.approved': event({ version: 1, payload: loan, internal: true }),
      'inventory.loan.declined': event({ version: 1, payload: loan, internal: true }),
      'inventory.loan.cancelled': event({ version: 1, payload: loan, internal: true }),
      'inventory.item.withdrawn': event({ version: 1, payload: item.extend({ reason: z.enum(['out-of-service', 'missing', 'disposed']) }) }),
      'inventory.item.restored': event({ version: 1, payload: item }),
      'inventory.inspection.recorded': event({ version: 1, payload: item.extend({ inspectionId: z.string(), kindId: z.string(), result: z.enum(['pass', 'fail']) }) }),
      'inventory.fault.reported': event({ version: 1, payload: item.extend({ faultId: z.string() }), internal: false }),
      'inventory.disposal.done': event({ version: 1, payload: item.extend({ disposalId: z.string(), method: z.enum(DISPOSAL_METHODS) }) }),
      'inventory.fault.closed': event({ version: 1, payload: item.extend({ faultId: z.string(), outcome: z.enum(['repaired', 'written-off']) }), internal: false }),
    },
    // Messages about a loan go once its change has committed; production loans follow the production (L9),
    // and due instants follow a change to the day (L8).
    listens: {
      'inventory.loan.requested': 'tell-department',
      'inventory.loan.approved': 'tell-borrower',
      'inventory.loan.declined': 'tell-borrower',
      'inventory.loan.cancelled': 'tell-borrower',
      'core.performance.rescheduled': 'follow-production',
      'core.performance.moved': 'follow-production',
      'core.performance.cancelled': 'follow-production',
      'core.production.cancelled': 'cancel-production-loans',
      'core.setting.changed': 'follow-day-rule',
      'inventory.fault.reported': 'tell-fault',
    },
  },
})
