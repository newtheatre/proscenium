// What the live door says about each result: its tone, icon, headline and line, for the banner and
// Last scans. `startsAt` is when the performance at this door starts, for "earlier tonight".
import type { DoorElsewhere } from './useDoorElsewhere'

export interface DoorScan {
  result: string
  admittedAt?: number
  card?: { headline: string, line: string, state: 'ok' | 'attention' }
  booking?: { reference: string, buyer: string | null, ticketType: string, admitted: number, tickets: number }
  reservation?: { reference: string, buyer: string | null, tickets: number, amountDueMinor: number, currency: string }
  requirement?: { reason: string | null, ticketType: string }
  unchecked?: boolean
  ticketId?: string
  overridable?: boolean
  ticketPerformance?: DoorElsewhere
  reference?: string
  pass?: { reason: string, remedy: string | null }
  viaPass?: { booked: boolean }
}
export interface DoorNotMet { ticketId: string, requirement: { reason: string | null, ticketType: string }, overridable?: boolean }
export interface DoorRow { id: string, reference: string, buyer: string | null, channel?: string, at?: number, tickets: number, admitted: number, unpaid?: { amountDueMinor: number, currency: string }, access?: true }
export type DoorTone = 'success' | 'warning' | 'info' | 'error'
/** `who` names the booking a result was about, for Last scans; `collect` is a reservation to send to the till. */
export interface DoorShown { tone: DoorTone, icon: string, headline: string, line: string, at: number, who?: string, collect?: string, override?: { ticketId: string, ticketType: string, reason: string | null } }

// Another performance's ticket is ours, so it is amber, with the show and time to tell them (D1).
const TONES: Record<string, DoorTone> = { admitted: 'success', card: 'success', already_admitted: 'warning', wrong_performance: 'warning', not_paid: 'info', released: 'warning', pass: 'info', not_on_list: 'warning', card_offline: 'warning' }
export const DOOR_ICONS: Record<DoorTone, string> = { success: 'i-lucide-circle-check', warning: 'i-lucide-circle-alert', info: 'i-lucide-hand-coins', error: 'i-lucide-circle-x' }

export function useBoxOfficeDoorWords(options: { money: (minor: number, currency?: string) => string, startsAt: () => number | undefined }) {
  const { t } = useT()
  const { time } = useDates()
  const elsewhere = useDoorElsewhere()
  const { money } = options

  const lines: Record<string, (out: DoorScan) => string | null> = {
    admitted: (out) => {
      if (!out.booking) return null
      let line = t('box-office.live-door.line.admitted', { type: out.booking.ticketType, admitted: out.booking.admitted, tickets: out.booking.tickets, reference: out.booking.reference })
      if (out.viaPass?.booked) line = `${t('box-office.live-door.line.pass-booked')} ${line}`
      return out.unchecked ? `${line}. ${t('box-office.door.scan.unchecked')}` : line
    },
    requirement_not_met: out => out.requirement?.reason ? t('box-office.live-door.line.requirement_not_met', { type: out.requirement.ticketType, reason: out.requirement.reason }) : null,
    wrong_performance: out => elsewhere(out.ticketPerformance, options.startsAt()),
    already_admitted: (out) => {
      if (!out.booking) return null
      // Checked on the device, which knows the ticket is in but not when.
      return out.admittedAt
        ? t('box-office.live-door.line.already_admitted', { when: time(out.admittedAt), reference: out.booking.reference })
        : t('box-office.live-door.line.already_admitted-here', { reference: out.booking.reference })
    },
    pass: out => out.pass ? [out.pass.reason, out.pass.remedy].filter(Boolean).join(' ') : null,
    released: out => out.reservation ? t('box-office.live-door.line.released', { reference: out.reservation.reference, amount: money(out.reservation.amountDueMinor, out.reservation.currency) }) : null,
    not_paid: (out) => {
      if (!out.reservation) return null
      const owed = { count: out.reservation.tickets, amount: money(out.reservation.amountDueMinor, out.reservation.currency), reference: out.reservation.reference }
      return out.reservation.buyer ? t('box-office.live-door.line.not_paid-named', { ...owed, buyer: out.reservation.buyer }) : t('box-office.live-door.line.not_paid', owed)
    },
  }

  function toneOf(out: DoorScan): DoorTone {
    return out.result === 'card' && out.card?.state === 'attention' ? 'warning' : TONES[out.result] ?? 'error'
  }
  function lineOf(out: DoorScan): string {
    if (out.result === 'card' && out.card) return out.card.line
    return lines[out.result]?.(out) ?? t(`box-office.door.scan.result.${out.result}`, { when: out.admittedAt ? time(out.admittedAt) : '' })
  }
  // R-30: a holder of the override may admit anyway, never on their own booking; the server says when.
  function extras(out: DoorScan): Pick<DoorShown, 'who' | 'collect' | 'override'> {
    const about = out.booking ?? out.reservation
    const collect = out.result === 'not_paid' || out.result === 'released' ? out.reservation?.reference : undefined
    return {
      ...about ? { who: [about.buyer, about.reference].filter(Boolean).join(' · ') } : {},
      ...collect ? { collect } : {},
      ...out.result === 'requirement_not_met' && out.overridable && out.ticketId && out.requirement
        ? { override: { ticketId: out.ticketId, ticketType: out.requirement.ticketType, reason: out.requirement.reason } }
        : {},
    }
  }
  function describe(out: DoorScan): DoorShown {
    const tone = toneOf(out)
    const headline = out.result === 'card' && out.card ? out.card.headline : t(`box-office.live-door.result.${out.result}`)
    return { tone, icon: DOOR_ICONS[tone], headline, line: lineOf(out), at: Date.now(), ...extras(out) }
  }

  /** Something went wrong before the ticket could be checked, said in `line`. */
  const problem = (line: string): DoorShown => ({ tone: 'error', icon: DOOR_ICONS.error, headline: t('box-office.live-door.result.problem'), line, at: Date.now() })

  /** Let in by name: how many went in, or that they were in already. */
  const admittedNow = (admitted: number, line: string, who: string): DoorShown => {
    const tone: DoorTone = admitted ? 'success' : 'warning'
    return { tone, icon: DOOR_ICONS[tone], headline: t(admitted ? 'box-office.live-door.result.admitted' : 'box-office.live-door.result.already_admitted'), line, at: Date.now(), who }
  }

  // Let in by name, a ticket whose requirement is not met is left out and offered Admit anyway, as for a scan (ruling 6).
  function notMetShown(notMet: DoorNotMet[], admitted: number, who: string): DoorShown {
    const [first] = notMet
    const said = describe({ result: 'requirement_not_met', ...first })
    const line = [
      admitted ? t('box-office.live-door.line.not-met-admitted', { count: admitted }) : null,
      said.line,
      notMet.length > 1 ? t('box-office.live-door.line.not-met-more', { count: notMet.length - 1 }) : null,
    ].filter(Boolean).join(' ')
    return { ...said, line, who }
  }

  return { describe, problem, admittedNow, notMetShown }
}
