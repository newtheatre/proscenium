// One action on a record: posted under the record's address, a toast either way, a refresh only when done.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp, type Refusal } from '../../../../tests/unit/app-stubs'
import { useAvailabilityAct } from '../../app/composables/useAvailabilityAct'

function setup(fail?: Refusal, phrase = (s?: string) => s || undefined) {
  const app = stubApp(null, { fail: () => fail })
  vi.stubGlobal('useRefusal', () => ({ toRefusal: (e: unknown) => e as Refusal, phrase }))
  const refreshes = { count: 0 }
  const act = useAvailabilityAct(() => '/api/availability/requests/req_1', async () => { refreshes.count++ })
  return { app, act, refreshes }
}

afterEach(() => vi.unstubAllGlobals())

describe('useAvailabilityAct', () => {
  it('posts the action, says it was done and refreshes', async () => {
    const { app, act, refreshes } = setup()
    expect(await act('remind', {}, 'Reminded')).toBe(true)
    expect(app.calls).toEqual([{ path: '/api/availability/requests/req_1/remind', options: { method: 'POST', body: {} } }])
    expect(app.toasts).toEqual([{ title: 'Reminded', color: 'success' }])
    expect(refreshes.count).toBe(1)
  })

  it('says why a refused action was not done and leaves the page as it was', async () => {
    const { app, act, refreshes } = setup({ reason: 'Already reminded today', remedy: 'Try tomorrow' })
    expect(await act('remind', {}, 'Reminded')).toBe(false)
    expect(app.toasts).toEqual([{ title: 'Already reminded today', description: 'Try tomorrow', color: 'error' }])
    expect(refreshes.count).toBe(0)
  })

  it('falls back to its own words when the refusal has none', async () => {
    const { app, act } = setup({ reason: '' })
    await act('cancel', { reason: null }, 'Cancelled')
    expect(app.calls[0]?.options?.body).toEqual({ reason: null })
    expect(app.toasts).toEqual([{ title: 'availability.mine.failed', description: undefined, color: 'error' }])
  })
})
