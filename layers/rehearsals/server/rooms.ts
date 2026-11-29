// A call's room (part 3, "Rooms"): its Spaces room booking is asked for, moved and given up in the
// call's own unit (B1 to B3), with the call as origin, booked for the manager making the call. Spaces'
// refusal comes back as rehearsals.room, with Spaces' code and its nearest free time inside.
import { isRefusal, refuse, type Actor, type UnitView } from '#kit'
import { cancelBookingsOfOrigin, changeBookingOfOrigin, requestBookingOfOrigin, type OriginRequest } from '#modules/spaces'
import type { Kind } from './kinds'
import { purposeOf } from './kinds'
import type { RoomState } from '../shared/states'

export const callOrigin = (callId: string) => ({ type: 'rehearsals.call', id: callId })

export interface RoomAsk { callId: string, productionId: string, bookableId: string, startsAt: number, endsAt: number, title: string, kind: Kind }

async function asking(actor: Actor, room: RoomAsk): Promise<OriginRequest> {
  return {
    origin: callOrigin(room.callId),
    bookableId: room.bookableId,
    purposeId: await purposeOf(room.kind),
    startsAt: room.startsAt,
    endsAt: room.endsAt,
    productionId: room.productionId,
    bookedFor: actor.accountId ?? null,
    title: room.title,
  }
}

async function asSpacesSays<T>(ask: () => Promise<T>): Promise<T> {
  try {
    return await ask()
  }
  catch (error) {
    if (!isRefusal(error) || !error.code.startsWith('spaces.')) throw error
    return refuse('rehearsals.room', error.reason, { status: error.status, remedy: error.remedy, detail: { spaces: error.code, ...error.detail } })
  }
}

/** B1: the room booking for a new call, in its unit. Returns the room state the call starts with. */
export async function bookRoom(unit: UnitView, actor: Actor, room: RoomAsk): Promise<RoomState> {
  const request = await asking(actor, room)
  const answer = await asSpacesSays(() => requestBookingOfOrigin(unit, actor, request))
  return answer.state
}

/** B2: a change of time, room, kind or title moves the room booking in the call's unit. */
export async function moveRoom(unit: UnitView, actor: Actor, room: RoomAsk): Promise<RoomState> {
  const request = await asking(actor, room)
  const answer = await asSpacesSays(() => changeBookingOfOrigin(unit, actor, request))
  return answer.state
}

/** B3: cancelling, deleting, or moving to a place in words gives the room up in the same unit. */
export async function giveUpRoom(unit: UnitView, callId: string, actor: string | null): Promise<void> {
  await cancelBookingsOfOrigin(unit, callOrigin(callId), actor)
}
