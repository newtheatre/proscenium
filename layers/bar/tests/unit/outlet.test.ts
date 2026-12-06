// An outlet's page and the outlets list: the form an outlet opens with, the body each route takes, the
// choices each field offers, the line that describes an outlet, and saving a new or a known one.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { barOutletBody, barOutletForm, useBarOutletChoices, useBarOutletEditor, useBarOutletWords, type BarOutlet, type BarOutlets } from '../../app/composables/useBarOutlet'

const t = (key: string, values?: Record<string, unknown>) => values ? `${key} ${JSON.stringify(values)}` : key
beforeEach(() => {
  stubApp(null)
  vi.stubGlobal('useT', () => ({ t, te: (key: string) => key.startsWith('bar.') }))
})
afterEach(() => vi.unstubAllGlobals())

const foyer: BarOutlet = { id: 'foyer', name: 'Foyer bar', kind: 'bar', priceListId: 'standard', priceList: 'Standard', spaceId: 'foyer-space', stockLocationId: null, tillLayout: 'rail', favourites: ['pint'], active: true, selfService: true, sellRequirement: 'training:bar' }
const page = (over: Partial<BarOutlets> = {}): BarOutlets => ({
  outlets: [foyer],
  lists: [{ id: 'standard', name: 'Standard' }, { id: 'members', name: 'Members' }],
  spaces: [{ id: 'foyer-space', name: 'Foyer' }],
  locations: [{ id: 'cellar', name: 'Cellar' }],
  sizes: [
    { id: 'pint', product: 'Ale', size: 'Pint', category: 'Beer', pricedOn: ['standard'] },
    { id: 'crisps', product: 'Crisps', size: 'Each', category: 'Snacks', pricedOn: ['members'] },
  ],
  requirementChoices: { options: [], labels: { 'training:bar': 'bar.requirement.trained', 'training:cellar': 'Cellar course' } },
  ...over,
})

describe('barOutletForm and barOutletBody', () => {
  it('opens a known outlet with its values, none standing for an empty choice', () => {
    expect(barOutletForm(foyer, page())).toEqual({ name: 'Foyer bar', kind: 'bar', priceListId: 'standard', spaceId: 'foyer-space', stockLocationId: 'none', tillLayout: 'rail', favourites: ['pint'], selfService: true, sellRequirement: 'training:bar' })
  })

  it('opens a new outlet on the first list, and the only stock location when there is one', () => {
    expect(barOutletForm(undefined, page())).toMatchObject({ name: '', kind: 'bar', priceListId: 'standard', stockLocationId: 'cellar', tillLayout: 'chips', favourites: [], sellRequirement: 'none' })
    expect(barOutletForm(undefined, page({ locations: [] })).stockLocationId).toBe('none')
    expect(barOutletForm(undefined, null).priceListId).toBe('')
  })

  it('sends none as null, and a desk never serves itself', () => {
    const form = barOutletForm(foyer, page())
    expect(barOutletBody(form)).toEqual({ name: 'Foyer bar', kind: 'bar', priceListId: 'standard', spaceId: 'foyer-space', stockLocationId: null, tillLayout: 'rail', selfService: true, sellRequirement: 'training:bar' })
    expect(barOutletBody({ ...form, kind: 'desk', priceListId: '', spaceId: 'none', sellRequirement: 'none' })).toMatchObject({ kind: 'desk', priceListId: null, spaceId: null, selfService: false, sellRequirement: null })
  })
})

describe('useBarOutletChoices', () => {
  it('offers the lists, spaces, locations and layouts, with none first where a choice may be empty', () => {
    const form = barOutletForm(foyer, page())
    const c = useBarOutletChoices(() => page(), () => form)
    expect(c.kindItems.value.map(i => i.value)).toEqual(['bar', 'kiosk', 'desk'])
    expect(c.listItems.value).toEqual([{ value: 'standard', label: 'Standard' }, { value: 'members', label: 'Members' }])
    expect(c.spaceItems.value.map(i => i.label)).toEqual(['bar.screens.outlets.no-space', 'Foyer'])
    expect(useBarOutletChoices(() => page({ spaces: [] }), () => form).spaceItems.value[0]!.label).toBe('bar.screens.outlets.no-spaces')
    expect(c.locationItems.value.map(i => i.value)).toEqual(['none', 'cellar'])
    expect(c.layoutItems.value.map(i => i.value)).toEqual(['chips', 'folders', 'rail'])
  })

  it('pins only sizes priced on the outlet\'s list, and keeps one already pinned', () => {
    const form = barOutletForm(foyer, page())
    expect(useBarOutletChoices(() => page(), () => form).sizeItems.value).toEqual([{ value: 'pint', label: 'Ale · Pint', description: 'Beer' }])
    const members = { ...form, priceListId: 'members' }
    // "Each" is never shown: a one-size product is its name.
    expect(useBarOutletChoices(() => page(), () => members).sizeItems.value.map(i => i.label)).toEqual(['Ale · Pint', 'Crisps'])
    expect(useBarOutletChoices(() => null, () => null).sizeItems.value).toEqual([])
  })
})

describe('useBarOutletWords', () => {
  it('describes an outlet by what is set, naming a requirement in words', () => {
    const { describe: line } = useBarOutletWords(() => page())
    expect(line(foyer)).toBe([
      'bar.screens.outlets.kinds.bar',
      'bar.screens.outlets.sells-from {"list":"Standard"}',
      'Foyer',
      'bar.screens.outlets.layouts.rail',
      'bar.screens.outlets.favourite-count {"count":1}',
      'bar.screens.outlets.self-service-on',
      'bar.screens.outlets.requires {"what":"bar.requirement.trained"}',
    ].join(' · '))
    expect(line({ ...foyer, spaceId: null, favourites: [], selfService: false, sellRequirement: 'training:cellar' })).toBe('bar.screens.outlets.kinds.bar · bar.screens.outlets.sells-from {"list":"Standard"} · bar.screens.outlets.layouts.rail · bar.screens.outlets.requires {"what":"Cellar course"}')
  })
})

describe('useBarOutletEditor', () => {
  it('creates a new outlet, pins its favourites and answers its id', async () => {
    const app = stubApp(null, { reply: (path, method) => method === 'POST' && path === '/api/bar/outlets' ? { outletId: 'kiosk' } : undefined })
    vi.stubGlobal('useT', () => ({ t, te: () => false }))
    let refreshed = 0
    const editor = useBarOutletEditor(() => 'new', () => page(), async () => { refreshed++ })
    editor.reset()
    expect(editor.isNew.value).toBe(true)
    expect(editor.dirty.value).toBe(false)
    editor.form.value.name = 'Kiosk'
    editor.form.value.favourites = ['pint']
    expect(editor.dirty.value).toBe(true)
    expect(await editor.save()).toBe('kiosk')
    expect(app.calls.map(c => `${c.options?.method} ${c.path}`)).toEqual(['POST /api/bar/outlets', 'POST /api/bar/outlets/kiosk/favourites'])
    expect(app.calls[1]!.options?.body).toEqual({ variantIds: ['pint'] })
    expect(app.toasts).toEqual([{ title: 'bar.screens.outlets.created {"name":"Kiosk"}', color: 'success' }])
    expect(editor.dirty.value).toBe(false)
    expect(refreshed).toBe(1)
  })

  it('saves a known outlet and leaves its favourites alone when they did not change', async () => {
    const app = stubApp(null)
    vi.stubGlobal('useT', () => ({ t, te: () => false }))
    const editor = useBarOutletEditor(() => 'foyer', () => page(), async () => {})
    editor.reset()
    expect(editor.outlet.value?.name).toBe('Foyer bar')
    editor.form.value.tillLayout = 'folders'
    expect(await editor.save()).toBe('foyer')
    expect(app.calls.map(c => `${c.options?.method} ${c.path}`)).toEqual(['PATCH /api/bar/outlets/foyer'])
    expect(app.calls[0]!.options?.body).toMatchObject({ tillLayout: 'folders' })
    expect(app.toasts).toEqual([{ title: 'bar.screens.outlets.saved', color: 'success' }])
  })

  it('stays changed when a save is refused, so leaving still asks', async () => {
    stubApp(null, { fail: () => ({ reason: 'An outlet has that name.' }) })
    vi.stubGlobal('useT', () => ({ t, te: () => false }))
    const editor = useBarOutletEditor(() => 'foyer', () => page(), async () => {})
    editor.reset()
    editor.form.value.name = 'Kiosk'
    await expect(editor.save()).rejects.toEqual({ reason: 'An outlet has that name.' })
    expect(editor.dirty.value).toBe(true)
  })
})
