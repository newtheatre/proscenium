// A performance's rota as the console's rota page receives it, shared by the page and its dialogues.
export interface RotaPerson {
  assignmentId: string
  accountId: string
  name: string
  state: string
  // For someone who runs the rota only (FH-56 to FH-58).
  underEighteen?: true
  lateFinish?: string
  alcohol?: true
}
export interface RotaShift {
  id: string
  title: string | null
  dutyName: string
  places: number
  placesTaken: number
  callAt: number
  endsAt: number
  briefing: string | null
  state: 'draft' | 'published' | 'completed' | 'cancelled'
  people: RotaPerson[]
}

export const rotaShiftName = (s: Pick<RotaShift, 'title' | 'dutyName'>) => s.title ? `${s.dutyName}: ${s.title}` : s.dutyName

export const rotaShiftPath = (s: Pick<RotaShift, 'id'>, action = '') => `/api/front-of-house/shifts/${encodeURIComponent(s.id)}${action}`

/** A night's places filled and still wanted, across every shift that is not cancelled. */
export function rotaFilling(shifts: Pick<RotaShift, 'places' | 'placesTaken' | 'state'>[]): { filled: number, places: number, wanted: number } {
  const live = shifts.filter(s => s.state !== 'cancelled')
  return {
    filled: live.reduce((sum, s) => sum + s.placesTaken, 0),
    places: live.reduce((sum, s) => sum + s.places, 0),
    wanted: live.reduce((sum, s) => sum + Math.max(0, s.places - s.placesTaken), 0),
  }
}
