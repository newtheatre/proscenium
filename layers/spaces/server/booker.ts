// L7 for staff: a booker who is suspended, or holds no standing, is flagged when a booking is read,
// so it is never out of step with core. Nothing is stored.
import { first, useSetting } from '#kit'
import { standingOf } from '#modules/core'

export type BookerFlag = 'suspended' | 'no-standing' | null

export async function bookerFlag(accountId: string): Promise<BookerFlag> {
  const account = await first<{ disabled_at: number | null, first_signed_in_at: number | null }>('SELECT disabled_at, first_signed_in_at FROM core_accounts WHERE id = ?', accountId)
  if (!account) return null
  if (account.disabled_at) return 'suspended'
  if (!account.first_signed_in_at || !(await useSetting('core.members-area.enabled'))) return null
  return (await standingOf(accountId)).length ? null : 'no-standing'
}
