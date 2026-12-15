// The kit desk's choices that need no screen (S6): whether a scan names a line, and how a loan opens.
import type { DeskLine, DeskLoan } from '../../shared/desk'

export type DeskMode = 'out' | 'back'

export const deskMatches = (l: DeskLine, typed: string) => l.tag.toLowerCase() === typed.toLowerCase() || typed.endsWith(`/console/inventory/items/${l.itemId}`)

// Opening a loan by one of its items ticks that item and picks the mode its line is in, so a
// return is one scan and one press; a loan number with nothing left to go out opens in Return.
export function openingFor(loan: DeskLoan, typed: string): { mode: DeskMode | null, tick: string | null } {
  const lines = loan.lines.filter(l => !l.withLineId)
  const hit = lines.find(l => deskMatches(l, typed) && (l.state === 'promised' || l.state === 'out'))
  if (hit) return { mode: hit.state === 'out' ? 'back' : 'out', tick: hit.id }
  const onlyBack = !lines.some(l => l.state === 'promised') && lines.some(l => l.state === 'out')
  return { mode: onlyBack ? 'back' : null, tick: null }
}

export type DeskHoldUp = 'tick-out' | 'tick-back' | 'choose-reason' | 'needs-override'

// What stops the send, said beside the button rather than disabling it: nothing ticked, or a need not
// met and no reason chosen to let it go anyway (K4).
export function deskHoldUp(o: { mode: DeskMode, ticked: number, unmet: number, canOverride: boolean, reason: boolean }): DeskHoldUp | null {
  if (!o.ticked) return o.mode === 'out' ? 'tick-out' : 'tick-back'
  if (o.unmet && !o.reason) return o.canOverride ? 'choose-reason' : 'needs-override'
  return null
}
