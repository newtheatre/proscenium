// Recognising ticket income (Box office specification, part 3, "The ledger"). Ticket money is
// credited to deferred ticket income when it is paid and moved to ticket income only once the
// performance has taken place, by the daily task and by nothing else, so advance sales for a show
// that is later cancelled are never reported as income. What is moved is whatever is still deferred
// for the performance, so a sale or refund posted after it took place is carried on the next run,
// dated by that money; otherwise the move is dated by the performance, so it counts in its period.
import { all, today, type UnitView } from '#kit'
import { performanceBalances, postEntries } from '#modules/finance'

const DEFERRED = 'box-office.deferred-ticket-income'
const INCOME = 'box-office.ticket-income'

export interface Unrecognised { performanceId: string, productionId: string, deferredMinor: number, currency: string, occurredAt: number }

/**
 * Performances sold here that have taken place (in the window, if given, else ever) and still have
 * ticket money deferred, each dated by the performance or by the last money posted for it, if later.
 */
export async function unrecognised(window: { from?: number, to?: number } = {}): Promise<Unrecognised[]> {
  const bounds = [window.from === undefined ? '' : ' AND f.ends_at > ?', window.to === undefined ? '' : ' AND f.starts_at < ?'].join('')
  const done = {
    sql: `SELECT f.id FROM core_performances f WHERE f.state = 'completed' AND f.id IN (SELECT performance_id FROM box_office_performance_sales)${bounds}`,
    params: [window.from, window.to].filter(v => v !== undefined),
  }
  const held = (await performanceBalances({ systemKeys: [DEFERRED] }, done)).filter(b => b.balanceMinor !== 0)
  if (!held.length) return []
  const shows = new Map((await all<{ id: string, production_id: string, starts_at: number }>(
    `SELECT f.id, f.production_id, f.starts_at FROM core_performances f WHERE f.id IN (${done.sql})`, ...done.params)).map(f => [f.id, f]))
  // A liability's balance is a credit, so what is owed shows as a negative number here.
  return held.map((b) => {
    const show = shows.get(b.performanceId)!
    return { performanceId: b.performanceId, productionId: show.production_id, deferredMinor: -b.balanceMinor, currency: b.currency, occurredAt: Math.max(show.starts_at, b.lastOccurredAt) }
  })
}

/** Posts the move from deferred to income for one performance. Once a day at most, by its key. */
export async function recognise(unit: UnitView, due: Omit<Unrecognised, 'occurredAt'> & { occurredAt?: number }, key?: string): Promise<string> {
  const tags = { performanceId: due.performanceId, productionId: due.productionId }
  return postEntries(unit, {
    key: key ?? `box-office:performance:${due.performanceId}:recognised:${await today()}`,
    source: { module: 'box-office', type: 'performance', id: due.performanceId },
    kind: 'recognition',
    currency: due.currency,
    postedBy: null,
    occurredAt: due.occurredAt,
    entries: [
      { account: { key: DEFERRED }, amountMinor: due.deferredMinor, ...tags },
      { account: { key: INCOME }, amountMinor: -due.deferredMinor, ...tags },
    ],
  })
}
