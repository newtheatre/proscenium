// A value kept on this device: read back as it was kept, forgotten with null, and never a thrown
// error when the browser refuses storage or what it holds cannot be read.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deviceKept } from '../../app/utils/device-kept'

function storage(name: 'localStorage' | 'sessionStorage') {
  const stored = new Map<string, string>()
  vi.stubGlobal(name, { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k) })
  return stored
}
const refuse = () => { throw new Error('refused') }
const refusing = () => vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse })

afterEach(() => vi.unstubAllGlobals())

describe('a value kept on this device', () => {
  it('reads back what was kept, and nothing once it is forgotten', () => {
    const stored = storage('localStorage')
    const place = deviceKept<{ id: string, seats: number }>('test.place')
    expect([place.read(), place.look()]).toEqual([null, null])
    place.keep({ id: 'studio', seats: 40 })
    expect([place.read(), stored.get('test.place')]).toEqual([{ id: 'studio', seats: 40 }, '{"id":"studio","seats":40}'])
    place.keep(null)
    expect([place.read(), stored.has('test.place')]).toEqual([null, false])
  })

  it('keeps text as it is, with empty text as nothing', () => {
    const stored = storage('localStorage')
    const outlet = deviceKept('test.outlet', { text: true })
    outlet.keep('bar')
    expect([outlet.read(), stored.get('test.outlet')]).toEqual(['bar', 'bar'])
    stored.set('test.outlet', '')
    expect(outlet.read()).toBeNull()
  })

  it('keeps a value for this tab only when asked', () => {
    const tab = storage('sessionStorage')
    const device = storage('localStorage')
    deviceKept<number>('test.count', { tab: true }).keep(3)
    expect([tab.get('test.count'), device.has('test.count')]).toEqual(['3', false])
  })

  it('reads what cannot be read as nothing, and says so when looked at', () => {
    storage('localStorage').set('test.place', '{')
    const place = deviceKept<{ id: string }>('test.place')
    expect([place.read(), place.look()]).toEqual([null, undefined])
  })

  it('carries on when the browser refuses storage', () => {
    refusing()
    const place = deviceKept<{ id: string }>('test.place')
    expect(() => place.keep({ id: 'studio' })).not.toThrow()
    expect(() => place.keep(null)).not.toThrow()
    expect([place.read(), place.look()]).toEqual([null, undefined])
  })
})
