// The sign-up component's route (COM-03): signed out, the address joins each named list, pending
// where double opt-in applies, and the answer never says whether the address was known.
import { sql } from 'drizzle-orm'
import { refuse, useDb, type UnitView } from '#kit'
import type { SignupInput } from './inputs'
import type { ListRow } from './lists'
import { sendAlreadySubscribed, sendConfirmation } from './links'
import { subscribe, subscriptionOf } from './subscriptions'

async function openLists(keys: string[]): Promise<ListRow[]> {
  const rows = await useDb().all<ListRow>(sql`SELECT * FROM communications_lists WHERE key IN (SELECT value FROM json_each(${JSON.stringify(keys)})) AND state = 'active' AND join_mode = 'open'`)
  if (rows.length !== new Set(keys).size) refuse('communications.signup.unknown-list', 'One of these lists cannot be joined here.', { status: 422 })
  return rows
}

/** Signed in, each list is joined for the account at once; signed out, by the address, and the answer is always "check your email". */
export async function signUp(unit: UnitView, input: SignupInput, accountId: string | null): Promise<{ state: 'subscribed' | 'check-email' }> {
  const lists = await openLists(input.lists)
  if (accountId) {
    for (const list of lists) await subscribe(unit, { listId: list.id, subject: { accountId }, locale: input.locale, source: 'account' })
    return { state: 'subscribed' }
  }
  if (!input.email) refuse('communications.signup.email', 'Give the email address to send to.', { status: 422, fields: { email: 'required' } })
  const email = input.email.trim().toLowerCase()
  for (const list of lists.filter(l => l.side === 'audience')) {
    const result = await subscribe(unit, { listId: list.id, subject: { email }, locale: input.locale, source: 'signup' })
    if (result.confirmToken) await sendConfirmation(unit, { id: result.subscriptionId, list_id: list.id, email, locale: input.locale }, result.confirmToken)
    else if (!result.moved) await sendAlreadySubscribed(unit, (await subscriptionOf(list.id, { email }))!)
  }
  return { state: 'check-email' }
}
