// The guard for addresses under a shell's prefix (UI-07, UI-08). One rule, in this order:
// a signed-out visitor is sent to sign in and back; a signed-in person with no business in the
// shell is told the page does not exist; someone in the shell who lacks this screen's ability is
// told why and what would let them through. Staff in the console who follow a link into Admin are
// told they have no access and whom to ask, rather than that the page does not exist (L41): Admin's
// screens are no secret to them. A hidden link is tidiness; this is enforcement.
import { useSetting, type Actor } from '#kit'
import { abilityList, moduleTabOf, resolveEntry, shellOf, SHELL_PREFIXES } from '../../shared/navigation'
import { declaredEntries, holds, mayOpen } from './navigation'
import { isEntitled, isSignedIn } from './viewer'

export type AccessDecision
  = | { decision: 'allow' }
    | { decision: 'sign-in' }
    | { decision: 'not-found' }
    | { decision: 'redirect', to: string }
    | { decision: 'refused', refusal: { code: string, reason: string, remedy?: string, detail?: { ability: string } } }

/** Console staff who are not in Admin: the address exists, they may not open it, and an Owner can help. */
const NO_ADMIN: AccessDecision = { decision: 'refused', refusal: { code: 'core.access.no-admin', reason: 'core.access.no-admin.reason', remedy: 'core.access.no-admin.remedy' } }
const staffInAdmin = async (actor: Actor, shell: string) => shell === 'admin' && await isEntitled(actor, 'console')

/**
 * Where a signed-in person who is not a member goes from the members' area, while the area is on:
 * the account entry a module marks forNonMembers (My membership, which says when theirs ended and
 * how to renew or join). With no such entry, "not found" as before.
 */
async function notAMember(): Promise<AccessDecision> {
  if (!(await useSetting('core.members-area.enabled'))) return { decision: 'not-found' }
  const way = (await declaredEntries()).find(e => e.menu === 'account' && e.forNonMembers)
  return way ? { decision: 'redirect', to: `${way.to}?from=members` } : { decision: 'not-found' }
}

/**
 * Someone whose only work is in live mode, such as a steward who may only admit, who comes to the
 * console is sent to the Tonight hub rather than told it does not exist (D6, box office review).
 */
async function toTonight(actor: Actor, shell: string): Promise<AccessDecision | null> {
  return shell === 'console' && (await isEntitled(actor, 'live')) ? { decision: 'redirect', to: SHELL_PREFIXES.live } : null
}

export async function decideAccess(actor: Actor, path: string): Promise<AccessDecision> {
  const shell = shellOf(path)
  if (!shell) return { decision: 'allow' }
  const clean = (path.split(/[?#]/)[0] ?? '').replace(/(?<=.)\/$/, '')
  const isHome = clean === SHELL_PREFIXES[shell]
  if (isHome) {
    // A shell's home belongs to the shell: whoever is entitled to it may open it.
    if (!isSignedIn(actor)) return { decision: 'sign-in' }
    if (await isEntitled(actor, shell)) return { decision: 'allow' }
    if (shell === 'members') return notAMember()
    return (await toTonight(actor, shell)) ?? ((await staffInAdmin(actor, shell)) ? NO_ADMIN : { decision: 'not-found' })
  }
  const entries = (await declaredEntries()).filter(e => e.menu === shell)
  const entry = resolveEntry(entries, path)
  if (!entry) return { decision: 'not-found' }
  if (!isSignedIn(actor)) return { decision: 'sign-in' }
  if (shell === 'members' && !(await isEntitled(actor, shell))) return notAMember()
  if (!(await isEntitled(actor, shell))) {
    // A tab of a module's page in Admin opens for console staff who may use it in the console's
    // settings window, which draws the same screen; a link or bookmark to it lands there.
    const module = moduleTabOf(entry)
    if (module && holds(await mayOpen(actor, entry)) && (await isEntitled(actor, 'console'))) {
      return { decision: 'redirect', to: `/console?settings=${module}&screen=${encodeURIComponent(path)}` }
    }
    return (await toTonight(actor, shell)) ?? ((await staffInAdmin(actor, shell)) ? NO_ADMIN : { decision: 'not-found' })
  }
  const result = await mayOpen(actor, entry)
  // A screen opens for anyone who holds its ability, as the menu shows it to them. Confirming it is
  // you (a recent or a stronger sign-in) is asked by the API when the screen loads or does
  // something, where the browser confirms in place; refusing the page here instead turned every
  // reload of such a screen into a dead end, since a server render cannot ask.
  if (result.allowed || holds(result)) return { decision: 'allow' }
  const ability = abilityList(entry.ability)[0]
  return { decision: 'refused', refusal: { code: result.code, reason: result.reason, remedy: result.remedy, ...(ability ? { detail: { ability: abilityLabelKey(ability) } } : {}) } }
}

/** An ability's name in the catalogue, such as core.abilities.branding.edit.label. */
function abilityLabelKey(ability: string): string {
  const module = ability.split('.')[0]!
  return `${module}.abilities.${ability.slice(module.length + 1)}.label`
}
