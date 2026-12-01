// PP-09, PP-10: the team a proposal names in its "Who is in it" group. Each is credited by printed name
// when the show is accepted; one whose address is an account's verified address is also on the entry.
import { all, first } from '#kit'
import type { UnitView } from '#kit'
import { addCredit, listTerms } from '#modules/core'
import type { CreditInput } from '#modules/core'

interface Answer { value: unknown, text: string, entries?: Record<string, Answer | undefined>[] }
export interface Proposed { name: string, role: string, section: string, email: string | null }

const TEAM = 40 // not-policy: the bound on one proposal's team
const TEXT = 200 // not-policy: a credit's printed name and role
const SECTION = 'core.credit-section'
const text = (a: Answer | undefined) => (a?.text ?? '').trim().slice(0, TEXT)

/** The team as answered: a name and a role each, the section by its words, the address if given. */
export function teamFrom(team: Answer | undefined): Proposed[] {
  return (team?.entries ?? []).flatMap((e) => {
    const [name, role] = [text(e.name), text(e.role)]
    const email = typeof e.email?.value === 'string' ? e.email.value.trim().toLowerCase() : null
    return name && role ? [{ name, role, section: text(e.section).toLowerCase(), email }] : []
  }).slice(0, TEAM)
}

/** Each one as a production-wide credit by printed name, in the section named or else the first. */
export async function creditsFor(team: Proposed[]): Promise<CreditInput[]> {
  if (!team.length) return []
  const sections = await listTerms(SECTION)
  const fallback = sections[0]?.id
  return team.flatMap((p) => {
    const sectionTermId = sections.find(s => s.label.toLowerCase() === p.section)?.id ?? fallback
    return sectionTermId ? [{ creditedName: p.name, role: p.role, sectionTermId }] : []
  })
}

/** A show accepted on the board before its review ran: the team credited once, while the production has no credits. */
export async function creditLater(unit: UnitView, productionId: string, team: Proposed[]): Promise<void> {
  if (!team.length || await first('SELECT 1 FROM core_production_credits WHERE production_id = ?', productionId)) return
  for (const credit of await creditsFor(team)) await addCredit(unit, { productionId, ...credit })
}

/** Those whose address an account has verified join the entry as members, not told; nobody already on it changes. */
export async function writeTeam(unit: UnitView, entryId: string, team: Proposed[], at: number): Promise<void> {
  const addresses = [...new Set(team.map(p => p.email).filter((e): e is string => !!e))]
  if (!addresses.length) return
  const found = await all<{ accountId: string }>(`SELECT DISTINCT e.account_id AS accountId FROM core_account_emails e JOIN core_accounts a ON a.id = e.account_id
    WHERE e.address IN (SELECT value FROM json_each(?)) AND e.verified_at IS NOT NULL AND a.anonymised_at IS NULL`, JSON.stringify(addresses))
  if (!found.length) return
  unit.add({
    sql: `INSERT INTO programme_planning_entry_people (entry_id, account_id, role, told, created_at, updated_at)
          SELECT ?, value, 'member', 0, ?, ? FROM json_each(?) WHERE true ON CONFLICT (entry_id, account_id) DO NOTHING`,
    params: [entryId, at, at, JSON.stringify(found.map(f => f.accountId))],
  })
}
