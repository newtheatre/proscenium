// The console's works list and every change to it, with Nuxt's auto-imports stood in for.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useDescribedUpload } from '../../../core/app/composables/useDescribedUpload'
import type { ExhibitionSettings, Work, WorkFields, WorksView } from '../../shared/works'
import { useFestivalWorks } from '../../app/composables/useFestivalWorks'
import { usePrintedWorks } from '../../app/composables/usePrintedWorks'

// The kit's composable, auto-imported in the app.
let confirmed = true
beforeEach(() => {
  vi.stubGlobal('useDescribedUpload', useDescribedUpload)
  confirmed = true
  vi.stubGlobal('useConfirm', () => ({ confirm: async () => confirmed }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const work = (id: string) => ({ id, title: id, state: 'draft', sort: 0, artistLabel: null, image: null }) as unknown as Work
const view = () => ({ works: [work('a'), work('b'), work('c')] }) as unknown as WorksView

describe('useFestivalWorks', () => {
  it('adds, edits, moves, deletes and saves the exhibition, toasting a refusal', async () => {
    const app = stubApp(view(), { fail: (path, method) => method === 'DELETE' ? { reason: 'In use' } : undefined })
    const w = await useFestivalWorks('prd_1')
    await w.add({ title: 'New' } as WorkFields, 'k1')
    await w.update('a', { title: 'A' }, 'k2')
    await w.saveExhibition({} as ExhibitionSettings, 'k3')
    expect(await w.move(work('a'), 'shown')).toBe(true)
    expect(await w.remove(work('b'))).toBe(false)
    expect(app.calls.map(c => `${c.options?.method ?? 'GET'} ${c.path}`)).toEqual([
      'POST /api/festival/productions/prd_1/works',
      'PATCH /api/festival/works/a',
      'PUT /api/festival/productions/prd_1/exhibition',
      'POST /api/festival/works/a/state',
      'DELETE /api/festival/works/b',
    ])
    expect(app.offers.map(x => x.message.split(' ')[0])).toEqual(['festival.works.moved.shown'])
    expect(app.toasts.map(x => x.color)).toEqual(['error'])
    expect(w.busy.value).toBe(false)
  })

  it('offers Undo where the move has a way back, and deletes a draft only once confirmed', async () => {
    const app = stubApp(view())
    const w = await useFestivalWorks('prd_1')
    await w.move(work('a'), 'shown')
    expect(app.offers[0]!.undo).toBeUndefined()
    await w.move({ ...work('b'), state: 'shown' } as Work, 'withdrawn')
    await app.offers[1]!.undo()
    expect(app.calls.at(-1)).toMatchObject({ path: '/api/festival/works/b/state', options: { body: { to: 'shown' } } })
    confirmed = false
    expect(await w.remove(work('c'))).toBe(false)
    expect(app.calls.some(c => c.options?.method === 'DELETE')).toBe(false)
  })

  it('reorders the list at once and saves the whole order, ignoring a place with no work', async () => {
    const app = stubApp(view())
    const w = await useFestivalWorks('prd_1')
    w.reorder(9, 0)
    expect(app.calls).toHaveLength(0)
    w.reorder(0, 2)
    expect(w.data.value?.works.map(x => x.id)).toEqual(['b', 'c', 'a'])
    await vi.waitFor(() => expect(app.calls[0]?.options?.body).toEqual({ ids: ['b', 'c', 'a'] }))
  })

  it('uploads, describes and uses an image once it is ready, and removes one', async () => {
    vi.useFakeTimers()
    let looks = 0
    const app = stubApp(view(), {
      reply: (path, method) => {
        if (path === '/api/core/files' && method === 'POST') return { id: 'f1' }
        if (path === '/api/core/files/f1' && !method) return { state: looks++ ? 'ready' : 'pending' }
        return undefined
      },
    })
    const w = await useFestivalWorks('prd_1')
    const done = w.image(work('a'), new File(['x'], 'a.png', { type: 'image/png' }), 'A poster')
    await vi.advanceTimersByTimeAsync(1500)
    expect(await done).toBe(true)
    expect(app.calls.at(-1)).toMatchObject({ path: '/api/festival/works/a/image', options: { method: 'PUT', body: { fileId: 'f1' } } })
    expect(await w.removeImage(work('a'))).toBe(true)
    expect(app.offers.map(x => x.message.split(' ')[0])).toEqual(['festival.works.image-used', 'festival.works.image-removed'])
  })

  it('says when a file is refused or takes too long to check', async () => {
    vi.useFakeTimers()
    let state = 'quarantined'
    const app = stubApp(view(), {
      reply: (path, method) => path === '/api/core/files' ? { id: 'f1' } : !method ? { state } : undefined,
    })
    vi.stubGlobal('useRefusal', () => ({ toRefusal: (e: unknown) => ({ reason: (e as Error).message }) }))
    const w = await useFestivalWorks('prd_1')
    expect(await w.image(work('a'), new File(['x'], 'a'), '')).toBe(false)
    expect(app.toasts.at(-1)?.title).toBe('core.files.image-refused')
    state = 'pending'
    const slow = w.image(work('a'), new File(['x'], 'a'), '')
    await vi.advanceTimersByTimeAsync(1500 * 20)
    expect(await slow).toBe(false)
    expect(app.toasts.at(-1)?.title).toBe('core.files.image-slow')
  })
})

describe('usePrintedWorks', () => {
  it('leaves out withdrawn works, prints each price and links back', async () => {
    const works = [{ ...work('a'), sale: 'for-sale', price: 4500 }, { ...work('b'), sale: 'not-for-sale', price: null }, { ...work('c'), state: 'withdrawn' }]
    stubApp({ title: 'Open Studios', currency: 'GBP', works } as unknown as WorksView)
    vi.stubGlobal('useRoute', () => ({ params: { production: 'prd_1' } }))
    const titles: string[] = []
    const print = vi.fn((count: number) => count)
    vi.stubGlobal('usePrint', (title: () => string) => ({ printedAt: ref(0), actions: computed(() => [{ label: 'Print', onSelect: () => print(titles.push(title())) }]) }))
    const p = await usePrintedWorks(() => 'Labels')
    expect(p.printed.value.map(w => w.id)).toEqual(['a', 'b'])
    expect(p.printed.value.map(w => p.price(w))).toEqual(['GBP 45.00', 'festival.works.sale.not-for-sale'])
    expect(p.back.value[0]).toEqual({ label: 'Open Studios', to: '/console/programme/productions/prd_1?tab=festival.works' })
    p.actions.value[0]!.onSelect()
    expect(print).toHaveBeenCalled()
    expect(titles).toEqual(['Labels - Open Studios'])
  })
})
