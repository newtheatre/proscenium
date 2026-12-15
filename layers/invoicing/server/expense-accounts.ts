// The accounts a bill line may be coded to (I-07): Invoicing's own active expense accounts, since the
// ledger lets only an account's module post to it.
import { refuse } from '#kit'
import { ledgerAccounts } from '#modules/finance'

export const expenseAccounts = async () => (await ledgerAccounts()).filter(a => a.active && a.kind === 'expense' && a.module === 'invoicing').map(a => ({ id: a.id, code: a.code, name: a.name }))

/** Refuses approval of a line on another module's account (I-07): sent back to recode, not failed in the ledger. */
export async function refuseOthersAccounts(lines: { accountId: string | null, ownerKey: string | null, netMinor: number, taxMinor: number }[]): Promise<void> {
  const others = new Set((await ledgerAccounts()).filter(a => a.module !== 'invoicing').map(a => a.id))
  if (lines.some(l => !l.ownerKey && (l.netMinor || l.taxMinor) && l.accountId && others.has(l.accountId)))
    refuse('invoicing.line.account', 'A line is coded to an account that belongs to another module, which bills cannot post to.', { status: 409, remedy: 'Send it back so the line can be coded to one of the expense accounts bills post to.' }) // not-policy: HTTP status
}
