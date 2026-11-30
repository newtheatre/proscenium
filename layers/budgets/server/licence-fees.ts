// A licence fee falling due becomes a commitment (BC-18): one approved request on the production's budget,
// on its first live Rights line, keyed on the fee, replaced when the fee is announced again and withdrawn with it.
import { first, newId, nowMs, wordsFrom, type EventRow, type UnitView } from '#kit'
import catalogue from '../i18n/en-GB.json'

const say = wordsFrom(catalogue)
const DUE = 'productions.licence.fee-due'
const WITHDRAWN = 'productions.licence.fee-withdrawn'

interface Fee { feeId: string, productionId: string, kind: string, amountMinor: number, currency: string, dueOn: string, estimated: boolean }

/** A later announcement about the same fee, which its own job settles instead. */
async function superseded(event: EventRow, feeId: string): Promise<boolean> {
  return !!(await first('SELECT 1 FROM core_events WHERE name IN (?, ?) AND json_extract(payload, \'$.feeId\') = ? AND (announced_at > ? OR (announced_at = ? AND id > ?)) LIMIT 1',
    DUE, WITHDRAWN, feeId, event.announcedAt, event.announcedAt, event.id))
}

/** The first live Rights line of the production's approved budget in the fee's currency. */
function rightsLine(fee: Fee): Promise<{ id: string } | null> {
  return first<{ id: string }>(
    `SELECT l.id FROM budgets_lines l JOIN budgets_budgets b ON b.id = l.budget_id JOIN budgets_categories c ON c.id = l.category_id
      WHERE b.scope = 'production' AND b.production_id = ? AND b.state = 'approved' AND b.currency = ? AND l.kind = 'expense' AND l.archived_at IS NULL AND c.slug = 'rights'
      ORDER BY l.sort_order, l.id LIMIT 1`, fee.productionId, fee.currency)
}

const SOURCE = "source_module = 'productions' AND source_type = 'licence-fee' AND source_id = ?"
const existing = (feeId: string) => first<{ id: string, state: string }>(`SELECT id, state FROM budgets_spending_requests WHERE ${SOURCE}`, feeId)

/** Settles one announcement; 'waiting' while the production has no approved budget with a Rights line. */
export async function settleFee(unit: UnitView, event: EventRow): Promise<'done' | 'waiting'> {
  const fee = event.payload as unknown as Fee
  if (await superseded(event, fee.feeId)) return 'done'
  const request = await existing(fee.feeId)
  if (event.name === WITHDRAWN) {
    if (request?.state === 'approved') {
      unit.add({ sql: 'UPDATE budgets_spending_requests SET state = \'withdrawn\', updated_at = ? WHERE id = ? AND state = \'approved\'', params: [nowMs(), request.id] })
      unit.audit({ action: 'state', record: ['budgets.request', request.id], detail: { from: 'approved', to: 'withdrawn' } })
    }
    return 'done'
  }
  const description = say(`budgets.licence-fee.${fee.estimated ? 'estimated' : 'due'}`, { kind: say(`budgets.licence-fee.kinds.${fee.kind}`) })
  if (request) {
    // Announced again: what it asks for is replaced, the part already spent still covered.
    unit.add({ sql: 'UPDATE budgets_spending_requests SET amount_minor = max(?, fulfilled_minor), description = ?, needed_by = ?, updated_at = ? WHERE id = ? AND state = \'approved\'', params: [fee.amountMinor, description, fee.dueOn, nowMs(), request.id] })
    unit.audit({ action: 'update', record: ['budgets.request', request.id], detail: { fields: ['amount_minor', 'needed_by'] } })
    return 'done'
  }
  const line = await rightsLine(fee)
  if (!line) return 'waiting'
  const id = newId('bgr')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO budgets_spending_requests (id, requested_by, line_id, amount_minor, description, needed_by, state, decided_at, source_module, source_type, source_id, created_at, updated_at)
          VALUES (?, NULL, ?, ?, ?, ?, 'approved', ?, 'productions', 'licence-fee', ?, ?, ?)`,
    params: [id, line.id, fee.amountMinor, description, fee.dueOn, at, fee.feeId, at, at],
  })
  unit.audit({ action: 'create', record: ['budgets.request', id], detail: { amountMinor: fee.amountMinor } })
  return 'done'
}
