// Rehearsals this week (C2): one call as the console lists it, across every production.
import type { CallState, RoomState } from './states'

export interface WeekCall { id: string, productionId: string, production: string, slug: string, kind: string, title: string | null, startsAt: number, endsAt: number, place: string, roomState: RoomState, state: CallState }
