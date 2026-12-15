// A person's own calls (rule V1) and what they send about one (A1): seen, or cannot come with a note;
// none takes back a "seen" (Undo).
import { z } from 'zod'
import { words } from './fields'
import { RESPONSES, type CallState, type RoomState } from './states'

export type Response = typeof RESPONSES[number]

/** M1, M2: a room still requested, or lost, is not yet where the person goes. */
export const roomToConfirm = (state: RoomState) => state === 'requested' || state === 'lost'

export const responseInput = z.object({
  response: z.enum(RESPONSES),
  note: words(300), // not-policy: part 2's bound
}).strict()
export type ResponseInput = z.infer<typeof responseInput>

export interface MyCall {
  id: string
  productionId: string
  production: string
  slug: string
  kind: string
  title: string | null
  startsAt: number
  endsAt: number
  fromAt: number | null
  untilAt: number | null
  place: string
  roomState: RoomState
  state: CallState
  notes: string | null
  cancelNote: string | null
  order: { label: string, name: string | null, atLocal: string | null }[]
  response: Response
  responseNote: string | null
  /** A published call changed since it was first published, and not yet seen again. */
  changed: boolean
}

/** Someone else called to the same call, at their own times when they differ from the call's. */
export interface OtherCalled {
  name: string
  fromAt: number | null
  untilAt: number | null
}
