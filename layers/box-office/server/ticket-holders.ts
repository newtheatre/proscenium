// Communications' ticket holders (its part 4, N7): the accounts on a confirmed or reserved booking with
// a live line, paged in account id order so a snapshot is stable. Anonymous desk orders have no account.
import { all, first } from '#kit'

const PAGE = 500 // not-policy: subjects a page, as Communications pages its own

/** The lines a source counts: one performance's, or every performance of a production. */
export const ON_PERFORMANCE = 'l.performance_id = ?'
export const ON_PRODUCTION = 'l.performance_id IN (SELECT id FROM core_performances WHERE production_id = ?)'

const held = (lines: string) => `FROM box_office_orders o WHERE o.state IN ('confirmed', 'reserved') AND o.account_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM box_office_order_lines l WHERE l.order_id = o.id AND l.state = 'live' AND ${lines})`

export async function ticketHolderCount(lines: string, id: string): Promise<number> {
  return (await first<{ n: number }>(`SELECT count(DISTINCT o.account_id) AS n ${held(lines)}`, id))!.n
}

export async function ticketHolderPage(lines: string, id: string, cursor: string | null): Promise<{ subjects: { accountId: string }[], next: string | null }> {
  const rows = await all<{ id: string }>(`SELECT DISTINCT o.account_id AS id ${held(lines)} AND o.account_id > ? ORDER BY o.account_id LIMIT ?`, id, cursor ?? '', PAGE + 1)
  const taken = rows.slice(0, PAGE)
  return { subjects: taken.map(r => ({ accountId: r.id })), next: rows.length > PAGE ? taken.at(-1)!.id : null }
}

export async function holdsTicket(lines: string, id: string, accountId: string): Promise<boolean> {
  return !!(await first(`SELECT 1 AS one ${held(lines)} AND o.account_id = ? LIMIT 1`, id, accountId))
}
