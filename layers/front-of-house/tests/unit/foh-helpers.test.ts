// Front of house's small shared helpers: the emergency cards kept on the device, figures from other
// modules, acts on the server, and how a shift is named.
import { ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useAct } from '../../app/composables/useAct'
import { useFigureValue } from '../../app/composables/useFigureValue'
import { useKeptCards, type EmergencyCard } from '../../app/composables/useKeptCards'
import { useShiftName } from '../../app/composables/useShiftName'
import { rotaShiftName, rotaShiftPath } from '../../app/utils/rota'
import { shiftPage, timeText, timeValue } from '../../app/utils/rota-grid'

afterEach(() => vi.unstubAllGlobals())

const card: EmergencyCard = { venueId: 'main', venueName: 'Main', body: 'Evacuate by the stage door', reviewedOn: '2026-11-01', updatedAt: 1 }

describe('useKeptCards', () => {
  function keptOf(practising: boolean, answer: { fail?: boolean } = {}) {
    const app = stubApp(null, { fail: () => (answer.fail ? { reason: 'Offline' } : undefined), reply: () => ({ cards: [card] }) })
    const stored = new Map<string, string>()
    vi.stubGlobal('usePractising', () => ({ practising: ref(practising) }))
    vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) })
    return { ...app, stored, kept: useKeptCards() }
  }

  it('fetches every card ahead and keeps it, apart for practice', async () => {
    const { kept, stored } = keptOf(false)
    expect(kept.read()).toEqual([])
    await kept.fetchAhead()
    expect(kept.read()).toEqual([card])
    expect([...stored.keys()]).toEqual(['proscenium:front-of-house:emergency-cards'])
    const practice = keptOf(true)
    practice.kept.keep([card])
    expect([...practice.stored.keys()]).toEqual(['proscenium:practice:front-of-house:emergency-cards'])
  })

  it('keeps the copy it has when offline, and reads nothing from a broken store', async () => {
    const { kept, stored } = keptOf(false, { fail: true })
    kept.keep([card])
    await kept.fetchAhead()
    expect(kept.read()).toEqual([card])
    stored.set('proscenium:front-of-house:emergency-cards', '{')
    expect(kept.read()).toEqual([])
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('full') } })
    expect(() => kept.keep([card])).not.toThrow()
  })
})

describe('useFigureValue', () => {
  it('translates a label it knows and shows money in minor units', () => {
    stubApp(null)
    vi.stubGlobal('useT', () => ({ t: (k: string) => `t:${k}`, te: (k: string) => k.startsWith('front-of-house.') }))
    vi.stubGlobal('useMoneyText', () => ({ money: (minor: number, c: string) => `${c} ${(minor / 100).toFixed(2)}`, isCurrency: (u?: string) => u === 'GBP' }))
    const f = useFigureValue()
    expect(f.label('front-of-house.figure.sold')).toBe('t:front-of-house.figure.sold')
    expect(f.label('Main bar')).toBe('Main bar')
    expect(f.value(null)).toBe('t:front-of-house.figure.unavailable')
    expect(f.value(1250, 'GBP')).toBe('GBP 12.50')
    expect(f.value(4, 'seats')).toBe('4 seats')
    expect(f.value('Full')).toBe('Full')
  })
})

describe('useAct', () => {
  it('sends each act with an idempotency key of its own', async () => {
    const app = stubApp(null)
    const act = useAct()
    await act('/api/front-of-house/x', { method: 'POST', body: {}, headers: { 'x-extra': '1' } })
    await act('/api/front-of-house/x', { method: 'POST', body: {} })
    const keys = app.calls.map(c => c.options?.headers?.['idempotency-key'])
    expect(keys[0]).not.toBe(keys[1])
    expect(app.calls[0]?.options?.headers?.['x-extra']).toBe('1')
  })
})

describe('naming a shift', () => {
  it('says the duty and the show, else the occasion, else the duty alone', () => {
    stubApp(null)
    const name = useShiftName()
    expect(name({ dutyName: 'Usher', productionTitle: 'Hamlet', title: null })).toBe('front-of-house.shift.of-show {"duty":"Usher","show":"Hamlet"}')
    expect(name({ dutyName: 'Usher', productionTitle: null, title: 'Open day' })).toBe('front-of-house.shift.of-occasion {"duty":"Usher","title":"Open day"}')
    expect(name({ dutyName: 'Usher', productionTitle: null, title: null })).toBe('Usher')
    expect(rotaShiftName({ dutyName: 'Bar', title: 'Late' })).toBe('Bar: Late')
    expect(rotaShiftName({ dutyName: 'Bar', title: null })).toBe('Bar')
    expect(rotaShiftPath({ id: 'a/b' }, '/cancel')).toBe('/api/front-of-house/shifts/a%2Fb/cancel')
    expect(shiftPage('s 1')).toBe('/members/front-of-house/shifts/s%201')
  })

  it('reads and writes a time of day', () => {
    expect(timeValue('19:30')?.toString()).toBe('19:30:00')
    expect(timeValue('')).toBeUndefined()
    expect(timeValue('not a time')).toBeUndefined()
    expect(timeText('19:30:00')).toBe('19:30')
    expect(timeText(null)).toBe('')
  })
})
