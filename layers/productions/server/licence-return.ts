// The royalty return (part 3, PD-26): each completed performance's tickets, figure and royalty, read
// through core's readMeasure. Figures can be typed where Box office is off or a figure is unavailable;
// marking the return sent fixes the snapshot and makes the royalty line final.
import { z } from 'zod'
import { all, first, nowMs, refuse, today } from '#kit'
import type { UnitView } from '#kit'
import { readMeasure } from '#modules/core'
import { RETURN_BASES } from '../shared/rights'
import type { LicenceRow, ReturnLine, ReturnPanel } from '../shared/rights'
import { announceDue } from './licence-fees'
import { royaltyFor, royaltyTotal } from './royalty'
import { closeByRule, ruleAvailable } from './rules'

interface Performance { id: string, startsAt: number, label: string | null, day: string, done: number }

const performancesOf = (productionId: string) => all<Performance>(
  `SELECT id, starts_at AS startsAt, label, operating_day AS day, (state = 'completed' OR ends_at < ?) AS done
   FROM core_performances WHERE production_id = ? AND state IN ('scheduled', 'completed') ORDER BY starts_at`, nowMs(), productionId)

/** A figure by performance, or an empty map when it cannot be read. */
async function byPerformance(measure: string, productionId: string, performances: Performance[]): Promise<Map<string, number>> {
  if (!performances.length) return new Map()
  try {
    const answer = await readMeasure(measure, { from: performances[0]!.day, to: performances.at(-1)!.day, scope: { production: productionId }, by: ['performance'] }, null)
    return answer.state === 'ok' ? new Map(answer.rows.map(r => [r.keys.performance!, r.value])) : new Map()
  }
  catch {
    return new Map()
  }
}

const bearsReturn = (l: Pick<LicenceRow, 'feeBasis' | 'state'>) => l.state === 'granted' && (RETURN_BASES as readonly string[]).includes(l.feeBasis)

async function lines(licence: LicenceRow, performances: Performance[]): Promise<ReturnLine[]> {
  const [figures, tickets] = await Promise.all([
    licence.royaltyMeasure ? byPerformance(licence.royaltyMeasure, licence.productionId, performances) : new Map<string, number>(),
    byPerformance('box-office.tickets-sold', licence.productionId, performances),
  ])
  return performances.map((p) => {
    const figure = figures.get(p.id) ?? null
    return { performanceId: p.id, startsAt: p.startsAt, label: p.label, tickets: tickets.get(p.id) ?? null, figure, royalty: royaltyFor(licence, figure) }
  })
}

/** Each performance's line: as sent, or from the live figures until then (PD-26's report). */
export async function returnLines(licence: LicenceRow): Promise<ReturnLine[]> {
  if (!bearsReturn(licence)) return []
  if (licence.returnSentOn) {
    const snap = await first<{ snapshot: string }>('SELECT return_snapshot AS snapshot FROM productions_licences WHERE id = ?', licence.id)
    return (JSON.parse(snap!.snapshot) as { lines: ReturnLine[] }).lines
  }
  return lines(licence, await performancesOf(licence.productionId))
}

/** S4's return panel: shown once the last performance is over, or fixed as it was sent. */
export async function returnPanel(licence: LicenceRow): Promise<ReturnPanel | null> {
  if (!bearsReturn(licence)) return null
  if (licence.returnSentOn) {
    const snap = await first<{ snapshot: string }>('SELECT return_snapshot AS snapshot FROM productions_licences WHERE id = ?', licence.id)
    const fixed = JSON.parse(snap!.snapshot) as { lines: ReturnLine[], totalMinor: number }
    return { lines: fixed.lines, totalMinor: fixed.totalMinor, complete: true, sent: true }
  }
  const performances = await performancesOf(licence.productionId)
  if (!performances.length || performances.some(p => !p.done)) return null
  const shown = await lines(licence, performances)
  const total = royaltyTotal(licence, shown.map(l => l.figure))
  return { lines: shown, totalMinor: total, complete: total !== null, sent: false }
}

/** The day's estimate: the performances' figures so far, a missing one counting as nought. */
export async function estimateOf(licence: LicenceRow): Promise<number> {
  const shown = await lines(licence, await performancesOf(licence.productionId))
  return shown.reduce((sum, l) => sum + (royaltyFor(licence, l.figure ?? 0) ?? 0), 0)
}

export const sentInput = z.object({ figures: z.record(z.string(), z.number().int().min(0)).default({}) })

export async function markReturnSent(unit: UnitView, licence: LicenceRow, input: z.infer<typeof sentInput>): Promise<number> {
  const panel = await returnPanel(licence)
  if (!panel || panel.sent) refuse('productions.return.not-due', 'This licence has no return to send yet.', { status: 409, remedy: 'A return is sent once the last performance is over.' })
  const filled = panel!.lines.map((l) => {
    const figure = l.figure ?? input.figures[l.performanceId] ?? null
    return { ...l, figure, royalty: royaltyFor(licence, figure) }
  })
  const missing = filled.filter(l => l.royalty === null)
  if (missing.length) refuse('productions.return.figures-missing', 'Some performances have no figure.', { status: 422, remedy: 'Type the figure for each performance the box office cannot give.', fields: Object.fromEntries(missing.map(l => [`figures.${l.performanceId}`, 'Type the figure.'])) })
  const total = filled.reduce((sum, l) => sum + l.royalty!, 0)
  const on = await today()
  unit.add({
    sql: 'UPDATE productions_licences SET return_sent_on = ?, return_snapshot = ?, updated_at = ? WHERE id = ? AND return_sent_on IS NULL',
    params: [on, JSON.stringify({ lines: filled, totalMinor: total, measure: licence.royaltyMeasure }), nowMs(), licence.id],
  }).expect(1, { code: 'productions.return.already-sent', reason: 'The return was already marked sent.' })
  const line = await first<{ id: string, dueOn: string }>('SELECT id, due_on AS dueOn FROM productions_licence_fees WHERE licence_id = ? AND kind = \'royalty\' AND estimated = 1 AND withdrawn_at IS NULL', licence.id)
  if (line) {
    unit.add({ sql: 'UPDATE productions_licence_fees SET amount_minor = ?, estimated = 0, updated_at = ? WHERE id = ?', params: [total, nowMs(), line.id] })
    announceDue(unit, licence, { id: line.id, kind: 'royalty', amountMinor: total, dueOn: line.dueOn, estimated: false })
  }
  unit.audit({ action: 'update', record: ['productions.licence', licence.id], detail: { returnSent: true, totalMinor: total } })
  await settleReturnSent(unit, licence)
  return total
}

/** licence:return-sent, judged with this return counted as sent (the change is not committed yet). */
async function settleReturnSent(unit: UnitView, licence: LicenceRow): Promise<void> {
  const others = await first<{ n: number }>(`SELECT count(*) AS n FROM productions_licences WHERE production_id = ? AND id <> ? AND (state IN ('to-apply', 'applied', 'refused')
    OR (state = 'granted' AND fee_basis IN ('per-performance', 'royalty', 'royalty-with-minimum') AND return_sent_on IS NULL))`, licence.productionId, licence.id)
  if (others!.n === 0 && await ruleAvailable('licence:return-sent')) closeByRule(unit, licence.productionId, 'licence:return-sent', licence.id)
}

/** Daily (part 3 "Estimate the royalty"): each estimated line follows the figures and the return's date, announced only when either moved. */
export async function estimateRoyalties(unit: UnitView, licencesOf: (productionId: string) => Promise<LicenceRow[]>): Promise<number> {
  const open = await all<{ productionId: string }>(`SELECT DISTINCT l.production_id AS productionId FROM productions_licences l JOIN productions_licence_fees f ON f.licence_id = l.id
    WHERE f.estimated = 1 AND f.withdrawn_at IS NULL AND l.return_sent_on IS NULL`)
  let moved = 0
  for (const { productionId } of open) {
    for (const licence of (await licencesOf(productionId)).filter(bearsReturn)) {
      const line = licence.fees.find(f => f.estimated && !f.withdrawn)
      if (!line) continue
      const amount = await estimateOf(licence)
      const dueOn = licence.returnDueOn ?? line.dueOn
      if (amount === line.amountMinor && dueOn === line.dueOn) continue
      unit.add({ sql: 'UPDATE productions_licence_fees SET amount_minor = ?, due_on = ?, updated_at = ? WHERE id = ? AND estimated = 1', params: [amount, dueOn, nowMs(), line.id] })
      announceDue(unit, licence, { id: line.id, kind: 'royalty', amountMinor: amount, dueOn, estimated: true })
      moved++
    }
  }
  return moved
}
