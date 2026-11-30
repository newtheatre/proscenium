// The board's Season view (screen 4, PP-17): spaces against days, each day a count of what is on and
// how much of the board's day it uses. Shared by the server and the screen.
import type { BoardSpace } from './board'

export interface SeasonCell { spaceId: string, day: string, count: number, minutes: number }
export interface SeasonAnswer { plan: { id: string, version: number, state: string }, days: string[], dayMinutes: number, spaces: BoardSpace[], cells: SeasonCell[] }

/** The days from the first to the last, as dates. */
export function daysFrom(from: string, to: string): string[] {
  const out: string[] = []
  for (let at = Date.parse(`${from}T00:00:00Z`); at <= Date.parse(`${to}T00:00:00Z`); at += 86_400_000) out.push(new Date(at).toISOString().slice(0, 10)) // not-policy: a day in milliseconds
  return out
}
