// Keyed digests of email addresses (identity part 5): a module that must not keep an address keeps
// its digest, and finds it again for the account whose verified address it is. Never a plain hash.
import { all } from '#kit'
import { digest } from './crypto'
import { normaliseAddress } from './accounts'

// Each key name is its own key, derived from the session key, so one module's digests match no other's.
const purpose = (keyName: string) => `address-digest:${keyName}`

/** The digest of an address somebody typed, normalised as identity stores addresses. */
export async function addressDigest(address: string, keyName: string): Promise<string> {
  return await digest(purpose(keyName), normaliseAddress(address))
}

/** The digests of an account's verified addresses; none for a disabled, merged-away or erased account. */
export async function verifiedAddressDigests(accountId: string, keyName: string): Promise<string[]> {
  const rows = await all<{ address: string }>(
    `SELECT e.address FROM core_account_emails e JOIN core_accounts a ON a.id = e.account_id
      WHERE e.account_id = ? AND e.verified_at IS NOT NULL AND a.disabled_at IS NULL AND a.merged_into_id IS NULL AND a.anonymised_at IS NULL`, // exact-account: an alias has no addresses of its own to give
    accountId,
  )
  return await Promise.all(rows.map(r => addressDigest(r.address, keyName)))
}
