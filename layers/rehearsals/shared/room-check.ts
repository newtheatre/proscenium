// RH-18 (C6, part 5 P2): what Spaces would say to a call's room, asked as the manager types.
import { z } from 'zod'
import { id } from './fields'

const instant = z.coerce.number().int()
export const roomCheckInput = z.object({ productionId: id, kindTermId: id, bookableId: id, startsAt: instant, endsAt: instant, callId: id.optional() }).strict()
export type RoomCheckInput = z.infer<typeof roomCheckInput>

/** Confirmed at once, sent for a decision, or refused with Spaces' reason and its nearest free time. */
export interface RoomCheck { outcome: 'confirm' | 'request' | 'refused', reason: string | null, remedy: string | null, nearest: { startsAt: number, endsAt: number } | null }
