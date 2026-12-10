// Pins (UI-49): the rows a person keeps at the top of their console sidebar. They come with the
// console's menu, and a save replaces only the rows the person may open now, so a hidden pin stays.
import { sql } from 'drizzle-orm'
import { all, refuse, useSetting, type Actor, type UnitView } from '#kit'
import type { NavGroup } from '../../shared/navigation'
import { drawnPins, pinnable } from '../../shared/navigation-pins'

export interface Pins { pins: string[], pinLimit: number }

const pinLimit = async () => await useSetting('core.navigation.pin-limit') as number

async function storedPins(accountId: string): Promise<string[]> {
  const rows = await all<{ entry_id: string }>(
    'SELECT entry_id FROM core_navigation_pins WHERE account_id = ? ORDER BY position, entry_id', // exact-account: a pin is moved to the survivor by the merge handler
    accountId,
  )
  return rows.map(r => r.entry_id)
}

/** The viewer's pins that name a row of their sidebar now, in their order, with the limit. */
export async function pinsFor(actor: Actor, groups: readonly NavGroup[]): Promise<Pins> {
  const limit = await pinLimit()
  return { pins: actor.accountId ? drawnPins(groups, await storedPins(actor.accountId), limit) : [], pinLimit: limit }
}

/**
 * Replaces the viewer's pins with `pins`, in order. Refuses more than the limit, a repeat, and an
 * id that is no row of their sidebar now. Saving the same list twice changes nothing.
 */
export async function savePins(unit: UnitView, input: { accountId: string, groups: readonly NavGroup[], pins: string[] }): Promise<void> {
  const { accountId, groups, pins } = input
  const limit = await pinLimit()
  if (pins.length > limit) refuse('core.navigation.too-many-pins', `You can pin at most ${limit} entries.`, { status: 422, detail: { limit: String(limit) } }) // not-policy: HTTP status
  const open = pinnable(groups)
  if (new Set(pins).size !== pins.length || pins.some(id => !open.has(id))) refuse('core.navigation.unknown-pin', 'That is not an entry of your sidebar.', { status: 422 }) // not-policy: HTTP status
  unit.add(sql`DELETE FROM core_navigation_pins WHERE account_id = ${accountId} AND entry_id IN (SELECT value FROM json_each(${JSON.stringify([...open])}))`) // exact-account: a pin is moved to the survivor by the merge handler
  if (pins.length) unit.add(sql`INSERT INTO core_navigation_pins (account_id, entry_id, position) SELECT ${accountId}, value, key FROM json_each(${JSON.stringify(pins)})`)
}
