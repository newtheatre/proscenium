// An export profile in use with ledger accounts that have entries and no code: those lines would go
// out unmapped (E-08), so the treasurer is told before taking the file.
import { today } from '#kit'
import { coverage } from '../../build'
import { listProfiles } from '../../profiles'

const SINCE = '2000-01-01' // not-policy: earlier than any ledger entry

export default {
  async check() {
    const to = await today()
    const short: string[] = []
    for (const profile of (await listProfiles()).filter(p => p.archivedAt === null)) {
      const covered = await coverage(profile, SINCE, to)
      if (covered.unmappedAccounts.length) short.push(`${profile.name} (${covered.unmappedAccounts.length})`)
    }
    if (short.length) return { state: 'failing' as const, sentence: `Some ledger accounts with entries have no code in ${short.join(', ')}.`, remedy: 'Give each account a code under Admin > Modules > Exports, or mark it unmapped.' }
    return { state: 'ok' as const, sentence: 'Every account with entries has a code in each export profile.' }
  },
}
