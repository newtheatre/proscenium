// The accounts a bill line may be coded to: any active expense account in the ledger, from every module.
import { ledgerAccounts } from '#modules/finance'

export const expenseAccounts = async () => (await ledgerAccounts()).filter(a => a.active && a.kind === 'expense').map(a => ({ id: a.id, code: a.code, name: a.name }))
