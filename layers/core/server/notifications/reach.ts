// Two reads for a module that sends to many people (N4): whether an email would reach each
// account, and how a record's messages went, counted by delivery state.
import { all } from '#kit'
import type { RecordRef } from '#kit'
import { addressesFor, type Side } from '../identity/addresses'
import { suppressedAddresses } from './suppression'
import type { DeliveryState } from './notify'

export type Unreachable = 'no-address' | 'suppressed'

/** For each account, null when an email on that side would go, or why it would not. */
export async function emailReachability(accountIds: readonly string[], side: Side): Promise<Map<string, Unreachable | null>> {
  const addresses = await addressesFor(accountIds, side)
  const suppressed = await suppressedAddresses([...addresses.values()].filter((a): a is string => !!a))
  const out = new Map<string, Unreachable | null>()
  for (const [id, address] of addresses) out.set(id, !address ? 'no-address' : suppressed.has(address.toLowerCase()) ? 'suppressed' : null)
  return out
}

/** The deliveries of every message about this record on one channel, by state; states with none are left out. */
export async function deliveryCounts(subject: RecordRef, channel: 'email' | 'inbox' = 'email'): Promise<Partial<Record<DeliveryState, number>>> {
  const [type, id] = Array.isArray(subject) ? subject : [(subject as { type: string }).type, (subject as { id: string }).id]
  const rows = await all<{ state: DeliveryState, n: number }>(
    `SELECT d.state, count(*) AS n FROM core_notifications n JOIN core_notification_deliveries d ON d.notification_id = n.id
      WHERE n.subject_type = ? AND n.subject_id = ? AND d.channel = ? GROUP BY d.state`,
    type, id, channel,
  )
  return Object.fromEntries(rows.map(r => [r.state, r.n]))
}
