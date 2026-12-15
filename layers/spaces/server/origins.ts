// Bookables that are another module's records (SP-49, SP-50): the origin describes the thing and
// adds its own free predicate to every confirming statement. An origin whose module is off adds nothing.
import type { SQL } from 'drizzle-orm'
import { first, refuse, usePoint } from '#kit'
import type { OriginDescription, ResourceOrigin } from './points/resource-origin'

export const originRef = (type: string, id: string) => `${type}:${id}`
const split = (origin: string) => {
  const at = origin.lastIndexOf(':')
  return { type: origin.slice(0, at), id: origin.slice(at + 1) }
}

async function originFor(type: string): Promise<ResourceOrigin | null> {
  return (await usePoint<ResourceOrigin>('spaces.resource-origin')).find(c => c.value.recordType === type)?.value ?? null
}

/** One record, described by its module, or refused when nothing answers for it. */
export async function describeOrigin(type: string, id: string): Promise<OriginDescription> {
  const origin = await originFor(type)
  const [found] = origin ? await origin.describe([id]) : []
  return found ?? refuse('spaces.origin.not-found', 'There is no such thing to make bookable.', { status: 404 })
}

/** The origin's free predicate for a bookable, or none for a bookable of Spaces' own. */
export async function originFree(origin: string | null): Promise<((from: number | SQL, to: number | SQL) => SQL) | undefined> {
  if (!origin) return undefined
  const { type, id } = split(origin)
  const found = await originFor(type)
  return found ? await found.freePredicate(id) : undefined
}

/** The bookable made from a record, if there is one still in use. */
export async function bookableOfOrigin(type: string, id: string): Promise<{ id: string, state: string } | null> {
  return await first<{ id: string, state: string }>('SELECT id, state FROM spaces_bookables WHERE origin = ? AND state <> \'archived\'', originRef(type, id)) ?? null
}
