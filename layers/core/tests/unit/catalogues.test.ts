// A browser fetches a module's words only when a page needs them, each catalogue once.
import { describe, expect, it } from 'vitest'
import { catalogueLoader, catalogueModule } from '../../app/utils/catalogues'

function fake() {
  const fetched: string[] = []
  const held: Record<string, string> = {}
  const file = (path: string, words: Record<string, string>) => async () => {
    fetched.push(path)
    return words
  }
  const loader = catalogueLoader({
    '../../i18n/en-GB.json': file('core', { 'core.a.b': 'Core' }),
    '../../i18n/en-GB/people.json': file('core/people', { 'core.people.c': 'People' }),
    '../../../bar/i18n/en-GB.json': file('bar', { 'bar.a.b': 'Bar' }),
    '../../../../site/layers/x-tours/i18n/en-GB.json': file('x-tours', { 'x-tours.a.b': 'Tours' }),
  }, words => Object.assign(held, words))
  return { loader, fetched, held }
}

describe('catalogues in the browser', () => {
  it('names a catalogue by the module folder above i18n, the core\'s own as a glob in the core gives it', () => {
    expect(catalogueModule('../../i18n/en-GB.json')).toBe('core')
    expect(catalogueModule('../../i18n/en-GB/validation.json')).toBe('core')
    expect(catalogueModule('../../../box-office/i18n/en-GB.json')).toBe('box-office')
    expect(catalogueModule('../../../core/i18n/en-GB/people.json')).toBe('core')
    expect(catalogueModule('../../../../site/layers/x-tours/i18n/en-GB.json')).toBe('x-tours')
  })

  it('fetches only the named modules, with every part of each', async () => {
    const { loader, fetched, held } = fake()
    await loader.load(['core'])
    expect(fetched.sort()).toEqual(['core', 'core/people'])
    expect(held).toEqual({ 'core.a.b': 'Core', 'core.people.c': 'People' })
  })

  it('fetches every module when none is named, and each file only once', async () => {
    const { loader, fetched } = fake()
    await loader.load(['bar'])
    await Promise.all([loader.load(), loader.load()])
    expect(fetched.sort()).toEqual(['bar', 'core', 'core/people', 'x-tours'])
  })

  it('tries a file again after a failed fetch', async () => {
    let fails = 1
    const held: Record<string, string> = {}
    const loader = catalogueLoader({
      '../../../bar/i18n/en-GB.json': async () => {
        if (fails-- > 0) throw new Error('offline')
        return { 'bar.a.b': 'Bar' }
      },
    }, words => Object.assign(held, words))
    await expect(loader.load(['bar'])).rejects.toThrow('offline')
    await loader.load(['bar'])
    expect(held).toEqual({ 'bar.a.b': 'Bar' })
  })
})

describe('the catalogues on disk', () => {
  it('hold only keys that start with their own module, so a key names the file to fetch', async () => {
    const { globSync, readFileSync } = await import('node:fs')
    const files = globSync(['layers/*/i18n/en-GB.json', 'layers/*/i18n/en-GB/*.json', 'site/layers/*/i18n/en-GB.json', 'site/layers/*/i18n/en-GB/*.json'])
    expect(files.length).toBeGreaterThan(0)
    const strays = files.flatMap(file => Object.keys(JSON.parse(readFileSync(file, 'utf8')) as object)
      .filter(key => !key.startsWith(`${catalogueModule(file)}.`)).map(key => `${file}: ${key}`))
    expect(strays).toEqual([])
  })
})
