// What the live door says about each result, with Nuxt's auto-imports stood in for.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useBoxOfficeDoorWords } from '../../app/composables/useBoxOfficeDoorWords'

const money = (minor: number, currency = 'GBP') => `${currency} ${(minor / 100).toFixed(2)}`

beforeEach(() => {
  stubApp(null)
  vi.stubGlobal('useDates', () => ({ time: (at: number) => `at ${at}` }))
  vi.stubGlobal('useDoorElsewhere', () => (there: { title: string } | undefined, here: number | undefined) => `elsewhere ${there?.title} ${here}`)
})
afterEach(() => vi.unstubAllGlobals())

const words = () => useBoxOfficeDoorWords({ money, startsAt: () => 1000 })

describe('useBoxOfficeDoorWords', () => {
  it('gives each result its tone, headline and line', () => {
    const { describe: say } = words()
    const admitted = say({ result: 'admitted', booking: { reference: 'ABC', buyer: 'Ada', ticketType: 'Adult', admitted: 1, tickets: 2 }, viaPass: { booked: true }, unchecked: true })
    expect(admitted).toMatchObject({ tone: 'success', icon: 'i-lucide-circle-check', headline: 'box-office.live-door.result.admitted', who: 'Ada · ABC' })
    expect(admitted.line).toBe('box-office.live-door.line.pass-booked box-office.live-door.line.admitted {"type":"Adult","admitted":1,"tickets":2,"reference":"ABC"}. box-office.door.scan.unchecked')
    expect(say({ result: 'wrong_performance', ticketPerformance: { id: 'p', title: 'Hamlet', label: null, startsAt: 5, venue: 'V' } })).toMatchObject({ tone: 'warning', line: 'elsewhere Hamlet 1000' })
    expect(say({ result: 'unknown' })).toMatchObject({ tone: 'error', line: 'box-office.door.scan.result.unknown {"when":""}' })
    expect(say({ result: 'card', card: { headline: 'Member', line: 'Current', state: 'attention' } })).toMatchObject({ tone: 'warning', headline: 'Member', line: 'Current' })
    expect(say({ result: 'pass', pass: { reason: 'No entries left.', remedy: null } }).line).toBe('No entries left.')
  })

  it('says when a ticket went in, here or at the server', () => {
    const { describe: say } = words()
    const booking = { reference: 'ABC', buyer: null, ticketType: 'Adult', admitted: 1, tickets: 1 }
    expect(say({ result: 'already_admitted', booking, admittedAt: 7 }).line).toBe('box-office.live-door.line.already_admitted {"when":"at 7","reference":"ABC"}')
    expect(say({ result: 'already_admitted', booking }).line).toBe('box-office.live-door.line.already_admitted-here {"reference":"ABC"}')
    expect(say({ result: 'already_admitted', admittedAt: 7 }).line).toBe('box-office.door.scan.result.already_admitted {"when":"at 7"}')
  })

  it('sends a reservation to the till with what it owes', () => {
    const { describe: say } = words()
    const reservation = { reference: 'RES', buyer: 'Bo', tickets: 2, amountDueMinor: 2400, currency: 'GBP' }
    const unpaid = say({ result: 'not_paid', reservation })
    expect(unpaid).toMatchObject({ tone: 'info', collect: 'RES', who: 'Bo · RES' })
    expect(unpaid.line).toContain('not_paid-named')
    expect(say({ result: 'not_paid', reservation: { ...reservation, buyer: null } }).line).toContain('"amount":"GBP 24.00"')
    expect(say({ result: 'released', reservation })).toMatchObject({ tone: 'warning', collect: 'RES' })
  })

  it('offers Admit anyway only where the server says it may be', () => {
    const { describe: say, notMetShown } = words()
    const requirement = { reason: 'Membership lapsed.', ticketType: 'Member' }
    expect(say({ result: 'requirement_not_met', requirement, ticketId: 't1', overridable: true }).override).toEqual({ ticketId: 't1', ticketType: 'Member', reason: 'Membership lapsed.' })
    expect(say({ result: 'requirement_not_met', requirement, ticketId: 't1' }).override).toBeUndefined()
    expect(say({ result: 'requirement_not_met', requirement: { reason: null, ticketType: 'Member' } }).line).toContain('box-office.door.scan.result.requirement_not_met')
    const shown = notMetShown([{ ticketId: 't1', requirement, overridable: true }, { ticketId: 't2', requirement }], 2, 'Ada · ABC')
    expect(shown.line).toBe('box-office.live-door.line.not-met-admitted {"count":2} box-office.live-door.line.requirement_not_met {"type":"Member","reason":"Membership lapsed."} box-office.live-door.line.not-met-more {"count":1}')
    expect(shown).toMatchObject({ who: 'Ada · ABC', override: { ticketId: 't1' } })
  })

  it('words a problem and an admission by name', () => {
    const { problem, admittedNow } = words()
    expect(problem('Offline.')).toMatchObject({ tone: 'error', headline: 'box-office.live-door.result.problem', line: 'Offline.' })
    expect(admittedNow(2, 'In.', 'Ada')).toMatchObject({ tone: 'success', headline: 'box-office.live-door.result.admitted', who: 'Ada' })
    expect(admittedNow(0, 'None.', 'Ada')).toMatchObject({ tone: 'warning', headline: 'box-office.live-door.result.already_admitted' })
  })
})
