// A person's bar tabs (BAR-28): staff tabs they hold, and floating tabs whose receipt address was one
// of their verified addresses, found by its digest. For "My bar tab", the download and erasure.
import { all } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { addressDigest, verifiedAddressDigests } from '#modules/core'
import { RECEIPT_KEY } from './tabs'

/** The digests the bar's receipt addresses are kept under, for addresses the person holds. */
export const digestsOf = (emails: string[]) => Promise.all(emails.map(e => addressDigest(e, RECEIPT_KEY)))

export interface PastTab { id: string, kind: string, outlet: string | null, state: string, totalMinor: number, currency: string, openedAt: number, closedAt: number | null }

const PAST = `SELECT t.id, t.kind, o.name AS outlet, t.state, t.total_minor AS totalMinor, t.currency, t.opened_at AS openedAt, t.closed_at AS closedAt
                FROM bar_tabs t LEFT JOIN bar_outlets o ON o.id = t.outlet_id`

/** Floating tabs kept under one of these digests, newest first. */
export async function tabsByDigest(digests: string[]): Promise<PastTab[]> {
  if (!digests.length) return []
  return await all<PastTab>(`${PAST} WHERE t.kind = 'floating' AND t.holder_email_digest IN (SELECT value FROM json_each(?)) ORDER BY t.opened_at DESC, t.id`, JSON.stringify(digests))
}

/** The floating tabs an account's verified addresses received receipts for. */
export async function receiptHistory(accountId: string): Promise<PastTab[]> {
  return await tabsByDigest(await verifiedAddressDigests(accountId, RECEIPT_KEY))
}

/** Every tab that is the person's, with what was on each, for their data download. */
export async function tabsForDownload(accountId: string, emails: string[]) {
  const digests = await digestsOf(emails)
  const tabs = await all<PastTab>(
    `${PAST} WHERE (t.kind = 'staff' AND t.holder_account IN (${accountScopeSql('?1')}))
        OR (t.kind = 'floating' AND t.holder_email_digest IN (SELECT value FROM json_each(?2))) ORDER BY t.opened_at, t.id`, // not-policy: numbered parameters
    accountId, JSON.stringify(digests),
  )
  if (!tabs.length) return []
  const lines = await all<{ tabId: string, at: number, item: string, quantity: number, amountMinor: number }>(
    `SELECT s.tab_id AS tabId, s.created_at AS at, p.name || CASE WHEN v.name = 'Each' THEN '' ELSE ', ' || v.name END AS item, l.quantity, l.amount_minor AS amountMinor
       FROM bar_sale_lines l JOIN bar_sales s ON s.id = l.sale_id JOIN bar_variants v ON v.id = l.variant_id JOIN bar_products p ON p.id = v.product_id
      WHERE s.tab_id IN (SELECT value FROM json_each(?)) AND s.state <> 'void' ORDER BY s.created_at, l.id`,
    JSON.stringify(tabs.map(t => t.id)),
  )
  return tabs.map(t => ({ ...t, lines: lines.filter(l => l.tabId === t.id).map(({ tabId: _tab, ...l }) => l) }))
}
