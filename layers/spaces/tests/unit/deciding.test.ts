// Deciding requests on the screens (A4, A7): a series shown once, and a plain request confirmed at once with Undo.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { onePerSeries } from '../../app/utils/requests'
import { useDecideRequest } from '../../app/composables/useDecideRequest'
import type { DecideRow } from '../../app/components/SpacesDecideDialog.vue'

afterEach(() => vi.unstubAllGlobals())

const row = (over: Partial<DecideRow> = {}): DecideRow => ({ id: 'bkg_1', title: 'Rehearsal', external: false, seriesId: null, dates: 1, bookedForName: 'Ann', bumps: [], plain: true, ...over })

describe('onePerSeries', () => {
  it('shows a series once, at its soonest date, with how many of its dates wait', () => {
    const rows = [{ id: 'a', seriesId: 's' }, { id: 'b', seriesId: null }, { id: 'c', seriesId: 's' }, { id: 'd', seriesId: 's' }]
    expect(onePerSeries(rows)).toEqual([{ id: 'a', seriesId: 's', dates: 3 }, { id: 'b', seriesId: null, dates: 1 }])
  })
})

describe('useDecideRequest', () => {
  it('confirms a plain request at once and offers Undo, which takes the confirm back', async () => {
    const app = stubApp(null)
    const decided = vi.fn(async () => {})
    const d = useDecideRequest(decided)
    await d.start(row(), 'confirm')
    expect(app.calls.map(c => c.path)).toEqual(['/api/spaces/bookings/bkg_1/confirm'])
    expect(d.open.value).toBe(false)
    expect(app.offers).toHaveLength(1)
    expect(app.offers[0]!.message).toContain('spaces.requests.confirmed-soon')
    await app.offers[0]!.undo()
    expect(app.calls.at(-1)).toMatchObject({ path: '/api/spaces/bookings/bkg_1/undo-confirm', options: { method: 'POST' } })
    expect(decided).toHaveBeenCalledTimes(2)
  })

  it('opens the dialog for a decline, a note, or a request that is not plain', async () => {
    const app = stubApp(null)
    const d = useDecideRequest(async () => {})
    d.start(row(), 'decline')
    expect(d.deciding.value?.verb).toBe('decline')
    d.open.value = false
    expect(d.deciding.value).toBeNull()
    d.start(row(), 'confirm', true)
    expect(d.deciding.value?.verb).toBe('confirm')
    d.start(row({ plain: false, seriesId: 'ser_1' }), 'confirm')
    expect(d.deciding.value?.row.seriesId).toBe('ser_1')
    expect(app.calls).toEqual([])
  })

  it('says why a confirm was refused, and offers no Undo', async () => {
    const app = stubApp(null, { fail: () => ({ reason: 'Someone else has just taken this time.', remedy: 'Choose another time.' }) })
    await useDecideRequest(async () => {}).start(row(), 'confirm')
    expect(app.toasts).toEqual([{ title: 'Someone else has just taken this time.', description: 'Choose another time.', color: 'error' }])
    expect(app.offers).toEqual([])
  })
})
