// Who is looking, as the shells need to know it. The members' side is identity's to decide
// (isMember, from the fact core.member and the members' area setting); identity's describeViewer
// gives the whole answer, in this shape, so no component ever tests a role or an ability: it
// draws from the name, the sides that are open and the entries the viewer may open.
import { usePoint, useSetting } from '#kit'
import { log } from '#kit/log'
import { useAccessProvider } from '#kit/access'
import { useRegistry } from '#kit/registry'
import type { Actor } from '#kit'
import type { NavItem, ShellName } from '../../shared/navigation'
import { allowedEntries, declaredEntries, holds, mayOpen, type DeclaredEntry } from './navigation'
import { abilityList, entryLabelKey, moduleTabOf } from '../../shared/navigation'
import { isMember } from '../identity/standings'
import type { OnShiftBar, OnShiftBarSource } from '../points/on-shift-bar'

export type Side = 'audience' | 'members' | 'console' | 'admin' | 'live'

export interface ViewerDescription {
  signedIn: boolean
  name?: string
  /** What the theatre calls the members' area (core.members-area.name). */
  membersName?: string
  sides: Side[]
  navigation: (NavItem & { shell: ShellName })[]
  /**
   * Set while the person holds something their sign-in is not strong enough to use: 'set-up' when
   * the account has no two-step sign-in, 'confirm' when a passkey or the app would make it strong.
   */
  strongerSignIn?: 'set-up' | 'confirm'
  /** The shift the person is on now (UI-05): the bar, and where sign-in lands. */
  onShift?: OnShiftBar
}

/** Whether a basic sign-in is keeping this person from something they hold, and what would put it right. */
async function strongerSignIn(actor: Actor): Promise<ViewerDescription['strongerSignIn']> {
  if (actor.kind !== 'person' || actor.assurance === 'strong') return undefined
  const provider = useAccessProvider()
  const registry = useRegistry()
  const held = await provider.grants!(actor)
  if (!held.some(g => g.ability && registry.abilities.get(g.ability)?.decl.assurance === 'strong')) return undefined
  return (await provider.strongSetUp?.(actor)) === false ? 'set-up' : 'confirm'
}

/** The first module to say the person is on shift now; one that fails is left out, never the page. */
async function onShiftBar(actor: Actor): Promise<OnShiftBar | undefined> {
  if (actor.kind !== 'person') return undefined
  for (const source of await usePoint<OnShiftBarSource>('core.on-shift-bar')) {
    const bar = await source.value.bar(actor).catch((error: unknown) => {
      log.warn('core.on-shift-bar.failed', { contribution: source.id, error: String(error) })
      return null
    })
    if (bar) return bar
  }
  return undefined
}

export function isSignedIn(actor: Actor): boolean {
  return actor.kind === 'person' || actor.kind === 'setup'
}

export { isMember }

// Entries are asked together, not one by one: an ordinary audience member holds none of them, so
// every entry is asked, and each answer can wait on the database.
async function holdsAny(actor: Actor, keep: (entry: DeclaredEntry) => boolean): Promise<boolean> {
  const entries = (await declaredEntries()).filter(e => keep(e) && abilityList(e.ability).length)
  return (await Promise.all(entries.map(e => mayOpen(actor, e)))).some(holds)
}

/** Console: holding any ability a console entry names. An entry that names no ability grants no entitlement. */
export function holdsConsole(actor: Actor): Promise<boolean> {
  return holdsAny(actor, e => e.menu === 'console')
}

/**
 * Whether the actor may open Admin (R-33): it has no ability of its own, so a person
 * sees it when they hold the ability of at least one admin entry.
 */
export function holdsAdmin(actor: Actor): Promise<boolean> {
  // A module's tabs do not open Admin: console staff change their module's settings from the console.
  return holdsAny(actor, e => e.menu === 'admin' && !moduleTabOf(e))
}

/**
 * Live mode: holding the ability of at least one live entry (a tile on the Tonight hub). Like site
 * administration it has no ability of its own; the modules that bring live screens decide who works
 * tonight through their entries' abilities, which may be held through a fact such as being on shift.
 */
export function holdsLive(actor: Actor): Promise<boolean> {
  return holdsAny(actor, e => e.menu === 'live')
}

export async function isEntitled(actor: Actor, shell: ShellName): Promise<boolean> {
  if (!isSignedIn(actor)) return false
  if (shell === 'account') return true
  if (shell === 'members') return isMember(actor)
  if (shell === 'console') return holdsConsole(actor)
  if (shell === 'admin') return holdsAdmin(actor)
  return holdsLive(actor)
}

/** Identity's describeViewer (part 4, "Services"): the name, the sides open and the entries the viewer may open. */
export async function describeViewer(actor: Actor): Promise<ViewerDescription> {
  if (!isSignedIn(actor)) return { signedIn: false, sides: ['audience'], navigation: [] }
  const [member, inConsole, inAdmin, inLive] = await Promise.all([isMember(actor), holdsConsole(actor), holdsAdmin(actor), holdsLive(actor)])
  const sides: Side[] = ['audience']
  if (member) sides.push('members')
  if (inConsole) sides.push('console')
  if (inAdmin) sides.push('admin')
  if (inLive) sides.push('live')
  const shells = member ? (['account', 'members'] as const) : (['account'] as const)
  const entries = await Promise.all(shells.map(async shell => (await allowedEntries(actor, shell)).map(e => ({ e, shell }))))
  const navigation: ViewerDescription['navigation'] = entries.flat().map(({ e, shell }) => ({ id: e.id, shell, label: e.label ?? entryLabelKey(e.id), to: e.to, icon: e.icon, match: e.match, count: e.countValue, order: e.order ?? 0 }))
  const membersName = sides.includes('members') ? await useSetting('core.members-area.name') as string : undefined
  const [stronger, onShift] = await Promise.all([strongerSignIn(actor), onShiftBar(actor)])
  return { signedIn: true, name: actor.name, membersName, sides, navigation: navigation.sort((a, b) => a.order - b.order), ...(stronger ? { strongerSignIn: stronger } : {}), ...(onShift ? { onShift } : {}) }
}
