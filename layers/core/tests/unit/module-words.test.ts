// Module words: a module named from the catalogue where it has a name, and the walks over what needs what.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { useModuleWords } from '../../app/composables/useModuleWords'
import type { ModuleView } from '../../app/utils/modules'

afterEach(() => vi.unstubAllGlobals())

function words(catalogue: Record<string, string>) {
  vi.stubGlobal('useT', () => ({ t: (key: string) => catalogue[key] ?? key, te: (key: string) => key in catalogue }))
  vi.stubGlobal('useDates', () => ({ language: computed(() => 'en-GB') }))
  return useModuleWords()
}
const view = (id: string, over: Partial<ModuleView> = {}) => ({ id, on: true, requires: [], requiredBy: [], ...over }) as ModuleView

describe('names and descriptions', () => {
  const w = words({
    'bar.module.name': 'Bar',
    'bar.module.description': 'Sell drinks',
    'core.navigation.groups.communications.label': 'Communications',
    'core.modules.page.core.name': 'Programme and people',
    'core.modules.page.core.description': 'Who and what',
  })

  it('names a module from its catalogue, then its menu group, then its id', () => {
    expect(w.nameOf('bar')).toBe('Bar')
    expect(w.nameOf('communications')).toBe('Communications')
    expect(w.nameOf('mystery')).toBe('mystery')
  })

  it('describes a module only where the catalogue does', () => {
    expect(w.descriptionOf('bar')).toBe('Sell drinks')
    expect(w.descriptionOf('mystery')).toBeUndefined()
  })

  it('names its page in Admin by what is looked for there, else as the module', () => {
    expect(w.pageNameOf('core')).toBe('Programme and people')
    expect(w.pageNameOf('bar')).toBe('Bar')
    expect(w.pageDescriptionOf('core')).toBe('Who and what')
    expect(w.pageDescriptionOf('bar')).toBe('Sell drinks')
    expect(w.pageDescriptionOf('mystery')).toBeUndefined()
  })

  it('joins names into a sentence', () => {
    expect(w.listOf(['Finance', 'Payments'])).toBe('Finance and Payments')
    expect(w.listOf(['A', 'B', 'C'])).toBe('A, B and C')
    expect(w.listOf([])).toBe('')
  })
})

describe('screensOf', () => {
  it('lists the screens that have a label, with the shell they open in', () => {
    const w = words({ 'bar.navigation.till.label': 'Till', 'bar.navigation.stock.label': 'Stock', 'core.modules.dialog.shell.main': 'Main menu' })
    const screens = w.screensOf({ screens: [{ id: 'bar.till', menu: 'main' }, { id: 'bar.stock', menu: 'side' }, { id: 'bar.hidden', menu: 'main' }] })
    expect(screens).toEqual([
      { id: 'bar.till', menu: 'main', label: 'Till', shell: 'Main menu' },
      { id: 'bar.stock', menu: 'side', label: 'Stock', shell: 'side' },
    ])
    expect(w.screensOf({ screens: undefined as never })).toEqual([])
  })
})

describe('what needs what', () => {
  const w = words({})
  const all = [
    view('a', { requires: ['b'], requiredBy: [] }),
    view('b', { requires: ['c'], requiredBy: ['a', 'd'] }),
    view('c', { requires: [], requiredBy: ['b'] }),
    view('d', { on: false, requires: ['b'], requiredBy: [] }),
  ]

  it('keeps a module on while a module still on requires it', () => {
    expect(w.keptOnBy(all[1]!, all)).toEqual(['a'])
    expect(w.keptOnBy(view('b', { on: false, requiredBy: ['a'] }), all)).toEqual([])
  })

  it('orders the dependants to switch off with the ones nothing needs first', () => {
    expect(w.dependantsOf(all[2]!, all)).toEqual(['a', 'b'])
    expect(w.dependantsOf(all[0]!, all)).toEqual([])
  })

  it('collects what a module needs, directly or not, once each', () => {
    expect(w.needsOf(all[0]!, all)).toEqual(['b', 'c'])
    expect(w.needsOf({ requires: ['b', 'c', 'zzz'] }, all)).toEqual(['b', 'c', 'zzz'])
    expect(w.needsOf({ requires: [] }, all)).toEqual([])
  })
})
