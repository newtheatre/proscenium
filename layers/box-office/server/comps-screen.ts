// The Complimentary tickets screen's reading (Box office specification, part 6): requests to decide,
// the person's own, those they decided, and every comp given that they may see, desk ones included.
import { sql } from 'drizzle-orm'
import { all, can, inAccountScope, nowMs, useSetting, type Actor } from '#kit'
import { accountLabels, getPerformance, getProduction, getTerm, listPerformances } from '#modules/core'
import { compsWhere, type CompRow, type CompState } from './comps'
import { usedOn } from './company-comps'
import { poolsOf } from './setup'

const MOST = 200 // not-policy: how many performances the form offers at once

export interface CompView {
  id: string
  state: CompState
  quantity: number
  createdAt: number
  decidedAt: number | null
  orderId: string | null
  reference: string | null
  performanceId: string
  show: string
  startsAt: number
  band: string
  forName: string
  reason: string
  requestedBy: string
  decidedBy: string | null
  route: 'asked' | 'booking'
  reservation: string | null
  givenSoFar?: number
  /** Companies part 13 (CO-50): the company asked for, its allowance, and what it holds or waits for on the production. */
  company: string | null
  companyAllowance: number | null
  companyUsed?: number
  /** Whether this person may open the order it made. */
  openable?: boolean
}

interface OrderFacts { id: string, reference: string, reserved_at: number | null }

function shape(r: CompRow, facts: { show: string, startsAt: number, band: string, reason: string }, order: OrderFacts | undefined, name: (id: string) => string): CompView {
  // A comp made from a booking (at the till, or Make complimentary) reuses a reservation; an asked-for one makes its own order.
  const route = order?.reserved_at ? 'booking' : 'asked'
  const waiting = r.state === 'requested' || r.state === 'approved'
  return {
    id: r.id, state: r.state, quantity: r.quantity, createdAt: r.created_at, decidedAt: r.decided_at, orderId: r.order_id, reference: order?.reference ?? null,
    performanceId: r.performance_id, ...facts, forName: name(r.for_account_id), requestedBy: name(r.requested_by), decidedBy: r.decided_by ? name(r.decided_by) : null, route,
    // A request still waiting with an order already named makes that reservation complimentary.
    reservation: route === 'booking' && waiting ? order?.reference ?? null : null,
    company: r.company_name, companyAllowance: r.company_allowance,
  }
}

/** Turns rows into what the screen shows, reading each performance, band, reason, order and name once. */
function viewer() {
  const performances = new Map<string, Awaited<ReturnType<typeof getPerformance>>>()
  const titles = new Map<string, string>()
  const bands = new Map<string, string>()
  const reasons = new Map<string, string>()
  const performanceOf = async (id: string) => {
    if (!performances.has(id)) performances.set(id, await getPerformance(id))
    return performances.get(id)!
  }
  const titleOf = async (productionId: string) => {
    if (!titles.has(productionId)) titles.set(productionId, (await getProduction(productionId)).title)
    return titles.get(productionId)!
  }
  async function view(rows: CompRow[]): Promise<CompView[]> {
    const names = await accountLabels(rows.flatMap(r => [r.for_account_id, r.requested_by, ...(r.decided_by ? [r.decided_by] : [])]))
    // As accountLabel says of an account it cannot find.
    const name = (id: string) => names[id] ?? 'Former member'
    const orderIds = [...new Set(rows.flatMap(r => r.order_id ? [r.order_id] : []))]
    const orders = new Map((await all<OrderFacts>('SELECT id, reference, reserved_at FROM box_office_orders WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(orderIds))).map(o => [o.id, o]))
    const out: CompView[] = []
    // One at a time, so each performance, band and reason is read once.
    for (const r of rows) {
      const performance = await performanceOf(r.performance_id)
      if (!bands.has(r.band_id)) for (const p of await poolsOf(r.performance_id)) bands.set(p.bandId, p.bandName)
      if (!reasons.has(r.reason_term_id)) reasons.set(r.reason_term_id, (await getTerm(r.reason_term_id))?.label ?? '')
      const facts = { show: await titleOf(performance.productionId), startsAt: performance.startsAt, band: bands.get(r.band_id) ?? '', reason: reasons.get(r.reason_term_id) ?? '' }
      out.push(shape(r, facts, r.order_id ? orders.get(r.order_id) : undefined, name))
    }
    return out
  }
  return { view, performanceOf, titleOf }
}

/** Tickets approved or issued so far on each performance, against `box-office.comps.per-performance`. */
async function givenOn(performanceIds: string[]): Promise<Map<string, number>> {
  const rows = await all<{ performance_id: string, total: number }>(`SELECT performance_id, sum(quantity) AS total FROM box_office_comp_requests
    WHERE state IN ('approved', 'issued') AND performance_id IN (SELECT value FROM json_each(?)) GROUP BY performance_id`, JSON.stringify([...new Set(performanceIds)]))
  return new Map(rows.map(r => [r.performance_id, r.total]))
}

/** Comps given that this person may see: their own, ones they could have decided, and any on a show whose figures they see. */
async function visibleGiven(actor: Actor, rows: CompRow[], mine: Set<string>, productionOf: (performanceId: string) => Promise<string>): Promise<CompRow[]> {
  const figures = new Map<string, boolean>()
  const out: CompRow[] = []
  for (const r of rows) {
    const productionId = await productionOf(r.performance_id)
    if (!figures.has(productionId)) figures.set(productionId, (await can(actor, 'box-office.report.view', ['core.production', productionId])).allowed)
    if (mine.has(r.id) || figures.get(productionId) || (await can(actor, 'box-office.comp.approve', ['box-office.comp-request', r.id])).allowed) out.push(r)
  }
  return out
}

export async function compsScreen(actor: Actor) {
  const { view, performanceOf, titleOf } = viewer()
  const mineRows = await compsWhere(inAccountScope('requested_by', actor.accountId!))
  // The ability refuses the requester, so their own requests never show as waiting for them.
  const waitingRows: CompRow[] = []
  for (const r of await compsWhere(sql`state = 'requested'`)) {
    if ((await can(actor, 'box-office.comp.approve', ['box-office.comp-request', r.id])).allowed) waitingRows.push(r)
  }
  const decidedRows = await compsWhere(sql`${inAccountScope('decided_by', actor.accountId!)} AND state IN ('issued', 'declined')`)
  const givenRows = await visibleGiven(actor, await compsWhere(sql`state = 'issued'`), new Set(mineRows.map(r => r.id)), async id => (await performanceOf(id)).productionId)

  const so = await givenOn(waitingRows.map(r => r.performance_id))
  const waiting = []
  for (const [i, r] of (await view(waitingRows)).entries()) {
    const ref = waitingRows[i]!.company_ref
    // What the company holds or waits for on the production, this request aside.
    const companyUsed = ref ? await usedOn(ref, (await performanceOf(r.performanceId)).productionId) - r.quantity : undefined
    waiting.push({ ...r, givenSoFar: so.get(r.performanceId) ?? 0, companyUsed })
  }

  // Only performances still to start: tickets for one under way are no use to anyone.
  const performances = []
  for (const p of (await listPerformances({ from: nowMs() })).filter(x => x.state !== 'cancelled' && x.startsAt > nowMs()).slice(0, MOST)) {
    if (!(await can(actor, 'box-office.comp.request', ['core.performance', p.id])).allowed) continue
    const bands = (await poolsOf(p.id)).map(b => ({ id: b.bandId, name: b.bandName }))
    if (bands.length) performances.push({ id: p.id, title: await titleOf(p.productionId), label: p.label, startsAt: p.startsAt, bands })
  }
  return {
    mine: await view(mineRows),
    waiting,
    decided: await view(decidedRows),
    given: await Promise.all((await view(givenRows)).map(async r => ({ ...r, openable: !!r.orderId && (await can(actor, 'box-office.order.view', ['box-office.order', r.orderId])).allowed }))),
    performances,
    needsApproval: await useSetting('box-office.comps.needs-approval') as boolean,
    cap: await useSetting('box-office.comps.per-performance') as number | null,
    now: nowMs(),
  }
}
