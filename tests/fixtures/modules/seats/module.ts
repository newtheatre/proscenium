// A test fixture, not a product module: just enough of a box office to prove the kit's guarantees.
import { z } from 'zod'
import { ability, call, defineAbilities, defineFacts, defineModule, factDecl, defineRecords, defineSettings, event, job, record, setting, task } from '#kit'
import { tables } from './server/db/schema'

export default defineModule({
  id: 'seats',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  uses: ['reports'],
  settings: defineSettings('seats', {
    'orders.max-seats': setting.integer({ default: 6, min: 1, max: 10, unit: 'seats.units.seats', change: 'seats.settings.manage' }),
  }),
  records: defineRecords('seats', { performance: record({ table: 'seats_performances' }) }),
  abilities: defineAbilities('seats', {
    'orders.sell': ability({ on: 'seats.performance', implies: ['orders.find'] }),
    'settings.manage': ability({ risk: 'privileged', implies: ['orders.sell'] }),
    'members.look-up': ability({ audit: 'read' }),
    'orders.find': ability({ impliable: true }),
    'figures.view': ability({ on: 'core.production' }),
  }),
  facts: defineFacts('seats', { regular: factDecl(), performer: factDecl({ on: 'seats.performance', pin: true }) }),
  tables,
  events: {
    announces: {
      'seats.performance.sold': event({ version: 1, payload: z.object({ performanceId: z.string(), quantity: z.number() }), internal: false }),
    },
  },
  jobs: {
    'seats.retry-flaky': job({ payload: z.object({ failTimes: z.number() }), retries: 3 }),
    'seats.wait-a-while': job({ payload: z.object({ deferTimes: z.number(), title: z.string() }), retries: 1 }),
    'seats.send-link': job({ payload: z.object({ title: z.string() }), retries: 1 }),
  },
  tasks: {
    'seats.count-seats': task({ dailyAt: '02:00' }),
  },
  calls: {
    'seats.take-payment': call({ reconcileAfter: '1m', giveUpAfter: '1h' }),
  },
  signing: [{ purpose: 'seats.door-code', rotateEvery: '90d', keepFor: '365d' }],
  contributes: {
    'core.requirement': [{ id: 'seats' }],
    'core.setup-step': [{ id: 'seats.first-performance', file: 'first-performance' }],
    'core.record-resolver': [{ id: 'seats.performance', file: 'performance' }],
    'core.record-tab': [{ id: 'seats.sales', record: 'gallery.production', ability: 'seats.orders.sell', component: 'SeatsSalesTab', order: 20 }],
    // A file the server makes for a performance, readable only through core.file-access.
    'core.file-slot': [{ id: 'seats.door-list', owner: 'seats.performance', ability: 'seats.settings.manage', accepts: ['json'], limit: 'core.files.brand-limit', access: 'record', textClass: 'personal', clean: false, source: 'server' }],
    'core.file-access': [{ id: 'seats.performance', file: 'seats-performance' }],
    // An extra figure that breaks down by less, and one no module offers (Reports K4).
    'reports.report': [{ id: 'seats.door', label: 'seats.report', description: 'seats.report', area: 'box-office', scope: 'none', period: 'chosen', breakdown: 'day', figures: ['seats.sold', 'seats.capacity'], extraFigures: ['seats.takings', 'nobody.figure'], ability: 'seats.figures.view' }],
    'core.measure': [{ id: 'seats.sold', file: 'sold' }, { id: 'seats.capacity', file: 'capacity' }, { id: 'seats.fill', file: 'fill' }, { id: 'seats.takings', file: 'takings' }],
    // Practice mode (kit tests): two scenarios on one live page, a sample set and a task check.
    'core.practice-scenario': [
      { id: 'seats.door', version: 1, label: 'seats.practice.door', summary: 'seats.practice.door-summary', minutes: 5, needs: ['seats'], samples: ['seats.sold'], start: '/live/door/{show}', routes: ['/live/door'], abilities: ['seats.orders.sell'], tasks: [{ id: 'sell', label: 'seats.practice.sell' }], runnable: ['seats.count-seats'] },
      { id: 'seats.desk', version: 1, label: 'seats.practice.desk', summary: 'seats.practice.desk-summary', minutes: 5, needs: ['seats'], samples: [], start: '/live/door', routes: ['/live/door'], abilities: ['seats.orders.find'] },
    ],
    'core.practice-sample': [{ id: 'seats.sold', file: 'sold' }],
    'core.practice-check': [{ id: 'seats.door', file: 'door' }],
    'core.operating-day': [{ id: 'seats.performances', table: 'seats_performances', key: 'id', instant: 'starts_at', day: 'operating_day', done: 'completed_at' }],
  },
})
