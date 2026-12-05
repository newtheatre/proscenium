// The erasure scan's eyes (tests/integration/erasure-scan.ts): who each erasure in this file was, read
// while the accounts still hold it, every account in the scope included. It writes nothing, so repeats are harmless.
import { all } from '#kit'
import { accountScopeSql } from '#kit/accounts'

export interface ErasedPerson { accountId: string, name: string | null, emails: string[] }

export const erasedPeople: ErasedPerson[] = []

export default {
  async erase(_unit: unknown, subject: { accountId?: string, emails: string[] }) {
    if (!subject.accountId || erasedPeople.some(p => p.accountId === subject.accountId)) return
    const rows = await all<{ id: string, name: string | null }>(`SELECT id, name FROM core_accounts WHERE id IN (${accountScopeSql('?1')})`, subject.accountId)
    for (const row of rows) erasedPeople.push({ accountId: row.id, name: row.name, emails: [...subject.emails] })
  },
}
