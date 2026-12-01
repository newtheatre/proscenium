// The erasure scan's eyes (tests/integration/erasure-scan.ts): who each erasure in this file was, read
// while the account still holds it. It writes nothing, so it is harmless on any stage it repeats.
import { first } from '#kit'

export interface ErasedPerson { accountId: string, name: string | null, emails: string[] }

export const erasedPeople: ErasedPerson[] = []

export default {
  async erase(_unit: unknown, subject: { accountId?: string, emails: string[] }) {
    if (!subject.accountId || erasedPeople.some(p => p.accountId === subject.accountId)) return
    const row = await first<{ name: string | null }>('SELECT name FROM core_accounts WHERE id = ?', subject.accountId)
    erasedPeople.push({ accountId: subject.accountId, name: row?.name ?? null, emails: [...subject.emails] })
  },
}
