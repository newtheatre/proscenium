// Standings (part 3, "The members' side"; part 6, "Facts"): what puts a person on the members'
// side. A standing is a live grant of a role marked as opening the members' area, or any fact a
// module marks `standing: true` that holds for the person now. Nothing here is stored: each answer
// is read when it is asked, so it can never fall out of step with what it sums.
import { all, fact, factHolders, isEnabled, nowMs, useContext, useSetting, type Actor } from '#kit'
import { useRegistry } from '#kit/registry'
import { HELD_BY, HOLDER, LIVE } from './grants'

export interface Standing {
  /** `role:<key>` for a role, or the fact's name. */
  source: string
  /** The role's name, for a role. */
  label?: string
}

/** The facts other modules declare as standings, of modules that are switched on. */
async function standingFacts(): Promise<string[]> {
  const out: string[] = []
  for (const [name, { module, decl }] of useRegistry().facts) {
    if (decl.standing && (await isEnabled(module))) out.push(name)
  }
  return out
}

const USABLE = 'a.first_signed_in_at IS NOT NULL AND a.disabled_at IS NULL AND a.merged_into_id IS NULL AND a.anonymised_at IS NULL'

async function roleStandings(accountId: string): Promise<Standing[]> {
  const at = nowMs()
  const rows = await all<{ key: string, name: string }>(
    `SELECT DISTINCT r.key, r.name FROM core_grants g
       JOIN core_roles r ON r.id = g.role_id AND r.opens_members_area = 1 AND r.archived_at IS NULL
       JOIN core_accounts a ON a.id = ${HOLDER}
      WHERE ${HELD_BY} AND ${USABLE} AND ${LIVE}
      ORDER BY r.name`,
    accountId, at, at,
  )
  return rows.map(r => ({ source: `role:${r.key}`, label: r.name }))
}

const personFor = (accountId: string): Actor => ({ kind: 'person', accountId })

/** Every standing an account holds now, each naming its source. Empty for an unclaimed or unusable account. */
export async function standingOf(accountId: string): Promise<Standing[]> {
  const out = await roleStandings(accountId)
  const actor = personFor(accountId)
  for (const name of await standingFacts()) if (await fact(name, actor)) out.push({ source: name })
  return out
}

/**
 * Whether an actor holds any standing now: the answer of the fact core.member. A role is checked
 * first, because it is one query; facts are asked only if no role gives one. Cached for the request.
 */
export async function hasStanding(actor: Actor): Promise<boolean> {
  if (!actor.accountId) return false
  const context = useContext()
  const key = `identityStanding:${actor.accountId}`
  if (key in context.cache) return context.cache[key] as boolean
  let holds = (await roleStandings(actor.accountId)).length > 0
  if (!holds) {
    for (const name of await standingFacts()) {
      if (await fact(name, actor)) {
        holds = true
        break
      }
    }
  }
  context.cache[key] = holds
  return holds
}

/**
 * Everybody who holds a standing now. A standing fact whose module declared no `holders` cannot be
 * listed; its holders are missing from this answer, and the caller is told by `complete: false`.
 */
export async function standingHolders(): Promise<{ accountIds: string[], complete: boolean }> {
  const facts = await holdersOf(await standingFacts())
  const ids = new Set([...await roleHolders(), ...facts.ids])
  return { accountIds: [...ids].sort(), complete: facts.complete }
}

/** Everybody a live role that opens the members' area gives a standing now. */
async function roleHolders(): Promise<string[]> {
  const at = nowMs()
  const rows = await all<{ account_id: string }>(
    `SELECT DISTINCT a.id AS account_id FROM core_grants g
       JOIN core_roles r ON r.id = g.role_id AND r.opens_members_area = 1 AND r.archived_at IS NULL
       JOIN core_accounts a ON a.id = ${HOLDER}
      WHERE ${USABLE} AND ${LIVE}`,
    at, at,
  )
  return rows.map(r => r.account_id)
}

/**
 * Whether the members' side is open to this actor now (ID-19 to ID-21): signed in, holding
 * core.member, and the theatre has the members' area switched on. Asked on every request, so the
 * area opens with no sign-out when a standing begins and closes quietly when the last one ends.
 */
export async function isMember(actor: Actor): Promise<boolean> {
  if (actor.kind !== 'person' || !actor.accountId) return false
  if (!(await useSetting('core.members-area.enabled'))) return false
  return fact('core.member', actor)
}

/** Every holder of these facts, and whether each could be listed. */
async function holdersOf(names: readonly string[]): Promise<{ ids: Set<string>, complete: boolean }> {
  const ids = new Set<string>()
  let complete = true
  for (const name of names) {
    const holders = await factHolders(name)
    if (holders === null) complete = false
    else holders.forEach(id => ids.add(id))
  }
  return { ids, complete }
}

/**
 * How many people would hold no standing once these modules are off (MEM-46): holders of the
 * modules' standing facts that no role and no other module's standing keeps. Null when none of
 * them declares a standing, or another module's holders cannot be listed (the count would be too high).
 */
export async function standingLostWith(moduleIds: readonly string[]): Promise<{ count: number, complete: boolean } | null> {
  const going = new Set(moduleIds)
  const names = await standingFacts()
  const theirs = names.filter(name => going.has(useRegistry().facts.get(name)!.module))
  if (!theirs.length) return null
  const losing = await holdersOf(theirs)
  const others = await holdersOf(names.filter(name => !theirs.includes(name)))
  if (!others.complete) return null
  const kept = new Set([...others.ids, ...await roleHolders()])
  // `complete` is false when the going modules' own holders cannot all be listed: then it is at least the count.
  return { count: [...losing.ids].filter(id => !kept.has(id)).length, complete: losing.complete }
}
