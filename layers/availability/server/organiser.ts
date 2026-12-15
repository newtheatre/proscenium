// Who organises a request, poll or meeting: whoever made it, or anyone who may find a time for anyone.
import { can, refuse, type Actor } from '#kit'

export const organises = async (madeBy: string, viewer: Actor) => madeBy === viewer.accountId || (await can(viewer, 'availability.find.anyone')).allowed

/** The record, refused unless the actor organises it. */
export async function organisedBy<T>(row: T, madeBy: string, actor: Actor, refusal: { code: string, reason: string }): Promise<T> {
  if (!await organises(madeBy, actor)) refuse(refusal.code, refusal.reason, { status: 403 })
  return row
}
