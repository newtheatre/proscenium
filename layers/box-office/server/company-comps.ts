// Complimentary tickets a company's contacts ask for (Companies part 13, CT5 to CT9). Each is an ordinary
// request carrying the company, issued at once within the company's allowance for the production, else
// left for an approver; the allowance is checked by the statement that inserts, so two asks cannot both
// take the last ticket.
import { sql } from 'drizzle-orm'
import { all, first, newId, nowMs, refuse, theatreTimeZone, useContext, useSetting, type UnitView } from '#kit'
import { accountLabels, getPerformance, listPerformances, notify } from '#modules/core'
import { cancelLines } from './cancel'
import { announceRequested, closeComps, compById, issueComps, prepareRequest } from './comps'
import { say } from './orders'
import { poolsOf } from './setup'

const MOST = 200 // not-policy: how many performances are offered at once
const TAKEN = { code: 'box-office.comp.allowance-taken', reason: 'Someone else from your company has just used the last of its allowance for this production.', remedy: 'Ask again, and it will wait for the box office.' }
const NOT_YOURS = { code: 'box-office.comp.not-company', reason: 'There is no such request from your company.' }
const NOT_ON_SALE = { code: 'box-office.comp.not-on-sale', reason: 'This performance is not on sale.', remedy: 'Choose a performance that is on sale.' }

/** CT8: of these performances, those whose sale is on sale now; the online on-sale time does not matter, as staff issue these. */
async function onSale(performanceIds: readonly string[]): Promise<Set<string>> {
  const rows = await all<{ id: string }>("SELECT performance_id AS id FROM box_office_performance_sales WHERE state = 'on_sale' AND performance_id IN (SELECT value FROM json_each(?))", JSON.stringify(performanceIds))
  return new Set(rows.map(r => r.id))
}

/** Tickets a company holds or is waiting for on one production: asks waiting or approved, and issued ones still booked. */
const USED = `SELECT coalesce(sum(r.quantity), 0) AS n FROM box_office_comp_requests r JOIN core_performances p ON p.id = r.performance_id
  WHERE r.company_ref = ? AND p.production_id = ? AND (r.state IN ('requested', 'approved')
    OR (r.state = 'issued' AND EXISTS (SELECT 1 FROM box_office_orders o WHERE o.id = r.order_id AND o.state = 'confirmed')))`

export interface CompanyAsk {
  companyRef: string
  companyName: string
  performanceId: string
  quantity: number
  email: string
  name: string
  reasonTermId: string
  allowance: number
  needsApproval: boolean
}

export async function usedOn(companyRef: string, productionId: string): Promise<number> {
  return (await first<{ n: number }>(USED, companyRef, productionId))?.n ?? 0
}

/** Whether the per-performance limit (`box-office.comps.per-performance`) leaves room for these, read now. */
async function capLeaves(performanceId: string, quantity: number): Promise<boolean> {
  const cap = await useSetting('box-office.comps.per-performance') as number | null
  if (cap === null) return true
  const given = await first<{ n: number }>('SELECT coalesce(sum(quantity), 0) AS n FROM box_office_comp_requests WHERE performance_id = ? AND state IN (\'approved\', \'issued\')', performanceId)
  return (given?.n ?? 0) + quantity <= cap
}

/** CT5 to CT7: the request, issued in the same batch when the allowance and the limit allow, else waiting. */
export async function requestForCompany(unit: UnitView, ask: CompanyAsk): Promise<{ requestId: string, issued: boolean }> {
  const actor = useContext().actor
  if (!(await onSale([ask.performanceId])).size) refuse(NOT_ON_SALE.code, NOT_ON_SALE.reason, { status: 409, fields: { performanceId: 'invalid' }, remedy: NOT_ON_SALE.remedy })
  const { bandId, accountId } = await prepareRequest(unit, ask)
  const productionId = (await getPerformance(ask.performanceId)).productionId
  const within = !ask.needsApproval
    && await usedOn(ask.companyRef, productionId) + ask.quantity <= ask.allowance
    && await capLeaves(ask.performanceId, ask.quantity)
  const at = nowMs()
  const requestId = newId('comp')
  unit.add({
    sql: `INSERT INTO box_office_comp_requests (id, performance_id, band_id, quantity, for_account_id, reason_term_id, requested_by, company_ref, company_name, company_allowance, state, created_at, updated_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?, ? WHERE ? = 0 OR (${USED}) + ? <= ?`,
    params: [requestId, ask.performanceId, bandId, ask.quantity, accountId, ask.reasonTermId, actor.accountId, ask.companyRef, ask.companyName, ask.allowance, at, at, within ? 1 : 0, ask.companyRef, productionId, ask.quantity, ask.allowance],
  }).expect(1, TAKEN)
  announceRequested(unit, requestId)
  if (!within) return { requestId, issued: false }
  await issueComps(unit, { id: requestId, performance_id: ask.performanceId, band_id: bandId, quantity: ask.quantity, for_account_id: accountId, order_id: null }, null)
  return { requestId, issued: true }
}

/** CT9: a waiting ask is withdrawn; issued tickets are cancelled as a buyer would, refunding nothing, before the start. */
export async function cancelForCompany(unit: UnitView, request: { companyRef: string, requestId: string, by: string | null }): Promise<void> {
  const row = await compById(request.requestId)
  const owned = row ? await first<{ company_ref: string | null }>('SELECT company_ref FROM box_office_comp_requests WHERE id = ?', row.id) : null
  if (!row || owned?.company_ref !== request.companyRef) refuse(NOT_YOURS.code, NOT_YOURS.reason, { status: 404 })
  if ((await getPerformance(row!.performance_id)).startsAt <= nowMs())
    refuse('box-office.comp.started', 'This performance has already started.', { status: 409, remedy: 'Ask the box office if something has changed.' })
  if (row!.state === 'requested') {
    await closeComps(unit, row!, 'withdrawn', { anyone: true })
    return
  }
  if (row!.state !== 'issued' || !row!.order_id) refuse('box-office.comp.changed', 'This request has just been decided or withdrawn.', { status: 409, remedy: 'Reload to see where it stands.' })
  await cancelLines(unit, row!.order_id!, { refund: 'none', kind: 'customer', by: request.by })
  const at = nowMs()
  unit.add(sql`UPDATE box_office_comp_requests SET state = 'withdrawn', updated_at = ${at} WHERE id = ${row!.id} AND state = 'issued'`).expect(1, { code: 'box-office.comp.changed', reason: 'This request has just been decided or withdrawn.' })
  unit.announce('box-office.comp-request.decided', { requestId: row!.id, state: 'withdrawn' }, { record: ['box-office.comp-request', row!.id] })
  unit.audit({ action: 'state', record: ['box-office.comp-request', row!.id], detail: { state: 'withdrawn', cancelled: true } })
}

/** CT8: productions with a performance on sale and still to start, soonest first, with the company's use of each. */
export async function offersForCompany(companyRef: string) {
  const now = nowMs()
  const byProduction = new Map<string, { productionId: string, title: string, used: number, performances: { id: string, startsAt: number, label: string | null }[] }>()
  const coming = (await listPerformances({ from: now })).filter(x => x.state !== 'cancelled' && x.startsAt > now)
  const selling = await onSale(coming.map(p => p.id))
  for (const p of coming.filter(x => selling.has(x.id)).slice(0, MOST)) {
    if (!(await poolsOf(p.id)).length) continue
    let entry = byProduction.get(p.productionId)
    if (!entry) {
      entry = { productionId: p.productionId, title: (await getPerformance(p.id)).productionTitle, used: await usedOn(companyRef, p.productionId), performances: [] }
      byProduction.set(p.productionId, entry)
    }
    entry.performances.push({ id: p.id, startsAt: p.startsAt, label: p.label })
  }
  return [...byProduction.values()]
}

interface AskRow { id: string, state: 'requested' | 'approved' | 'declined' | 'issued' | 'withdrawn', quantity: number, for_account_id: string, requested_by: string, performance_id: string, production_id: string, title: string, starts_at: number, reference: string | null, created_at: number }

/** Every ask made for the company, newest first, a page's worth. */
export async function asksOfCompany(companyRef: string) {
  const rows = await all<AskRow>(`SELECT r.id, r.state, r.quantity, r.for_account_id, r.requested_by, r.performance_id, p.production_id, pr.title, p.starts_at, o.reference, r.created_at
    FROM box_office_comp_requests r JOIN core_performances p ON p.id = r.performance_id JOIN core_productions pr ON pr.id = p.production_id
    LEFT JOIN box_office_orders o ON o.id = r.order_id WHERE r.company_ref = ? ORDER BY r.created_at DESC, r.id DESC LIMIT ${MOST}`, companyRef)
  const names = await accountLabels(rows.flatMap(r => [r.for_account_id, r.requested_by]))
  const now = nowMs()
  return rows.map(r => ({
    requestId: r.id,
    state: r.state,
    quantity: r.quantity,
    forName: names[r.for_account_id] ?? '',
    performanceId: r.performance_id,
    productionId: r.production_id,
    title: r.title,
    startsAt: r.starts_at,
    reference: r.reference,
    askedBy: names[r.requested_by] ?? '',
    askedById: r.requested_by,
    createdAt: r.created_at,
    cancellable: (r.state === 'requested' || r.state === 'issued') && r.starts_at > now,
  }))
}

/** CO-49: the contact who asked for a company is told what an approver decided; other requests tell nobody. */
export async function tellCompany(unit: UnitView, requestId: string, outcome: 'issued' | 'declined'): Promise<void> {
  const row = await first<{ company_name: string, requested_by: string, for_account_id: string, quantity: number, performance_id: string }>(
    'SELECT company_name, requested_by, for_account_id, quantity, performance_id FROM box_office_comp_requests WHERE id = ? AND company_ref IS NOT NULL', requestId)
  if (!row) return
  const [performance, names, locale, timeZone] = await Promise.all([
    getPerformance(row.performance_id),
    accountLabels([row.for_account_id]),
    useSetting('core.locale.language') as Promise<string | null>,
    theatreTimeZone(),
  ])
  await notify(unit, `box-office.company-comps-${outcome}`, {
    to: row.requested_by,
    variables: {
      company: row.company_name,
      tickets: say('box-office.email.tickets', { count: row.quantity }),
      forName: names[row.for_account_id] ?? '',
      show: performance.productionTitle,
      when: new Intl.DateTimeFormat(locale ?? 'en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone }).format(performance.startsAt),
    },
    subject: ['box-office.comp-request', requestId],
    dedupeKey: `box-office:company-comps:${requestId}`,
  })
}
