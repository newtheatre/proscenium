// Who may vote, judged live at the moment asked (R1, R5): the electorate's requirements, all met,
// unless an official let the person in or struck them off with a reason (EL-20).
import { can, first, isEnabled, refuse, requirements, usePoint, useSetting } from '#kit'
import { useRegistry } from '#kit/registry'
import { accountScopeSql } from '#kit/accounts'
import type { Actor } from '#kit'
import type { ElectionRow } from './elections'

export interface Standing { met: boolean, reason?: string, unavailable?: boolean }

export async function meetsElectorate(accountId: string, election: Pick<ElectionRow, 'id' | 'electorateRefs'>): Promise<Standing> {
  const row = await first<{ added: number, removed: number }>(`SELECT max(added_by IS NOT NULL AND removed = 0) AS added, max(removed) AS removed
    FROM elections_register WHERE election_id = ?2 AND account_id IN (${accountScopeSql('?1')})`, accountId, election.id)
  if (row?.removed) return { met: false, reason: 'The returning officer has struck you off for this election.' }
  if (row?.added) return { met: true }
  const answers = await requirements.check({ accounts: [accountId], refs: election.electorateRefs, record: ['elections.election', election.id], whenUnavailable: 'not-met' })
  const unmet = answers.find(a => a.verdict !== 'met')
  return unmet ? { met: false, reason: unmet.reason ?? 'You are not among those who may vote in this election.', unavailable: unmet.unavailable } : { met: true }
}

/** Screen 1 and 2: who may read an election's page. A draft, or a members' election to others, is not found. */
export async function mayRead(actor: Actor, election: ElectionRow): Promise<void> {
  if ((await can(actor, 'elections.election.view', ['elections.election', election.id])).allowed) return
  const hidden = () => refuse('core.not-found', 'There is no such election.', { status: 404 })
  if (election.state === 'draft') hidden()
  if (election.resultsAudience === 'public') return
  if (!actor.accountId || !(await meetsElectorate(actor.accountId, election)).met) hidden()
}

const FACT = 'fact:'
// Seat booking schemes are about tickets, never about who may vote.
const NOT_FOR_VOTING = new Set(['core.access-scheme'])

/** EL-19: who may vote, chosen from what the switched-on sources offer; facts only where their holders can be counted (E4). */
export async function electorateOptions(stored: readonly string[]): Promise<{ options: { value: string, label: string }[], defaults: string[] }> {
  const registry = useRegistry()
  const facts: string[] = []
  for (const [name, { module, decl }] of registry.facts) {
    if (decl.on || NOT_FOR_VOTING.has(name) || !registry.modules.get(module)?.handlers.facts?.[name]?.holders) continue
    if (await isEnabled(module)) facts.push(`${FACT}${name}`)
  }
  const described = await requirements.describe([...facts, ...stored])
  const others = (await usePoint('core.requirement')).filter(c => !NOT_FOR_VOTING.has(c.id))
  const offered = (await Promise.all(others.map(c => requirements.options(c.id, '')))).flat()
  const options = [
    ...facts.map(value => ({ value, label: described[value]!.label })),
    ...offered.map(o => ({ value: o.reference, label: o.label })),
  ]
  const known = new Set(options.map(o => o.value))
  for (const ref of stored) if (!known.has(ref) && described[ref]) options.push({ value: ref, label: described[ref].label })
  return { options, defaults: await useSetting('elections.defaults.electorate') as string[] }
}
