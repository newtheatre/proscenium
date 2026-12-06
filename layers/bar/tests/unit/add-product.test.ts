// Adding a product from a preset: its words, the category's usual preset and the age check it sets.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { ageChoice, ageRestrictedOf, useBarPresetWords, usualPresetOf, type AddCategory, type Preset } from '../../app/composables/useBarAddProduct'

afterEach(() => vi.unstubAllGlobals())

const preset = (over: Partial<Preset>): Preset => ({ id: 'own', builtIn: false, name: 'Wine', sizes: [{ name: '175 ml', measure: null }, { name: 'Bottle', measure: null }], groupIds: [], groupNames: [], ageRestricted: null, mixer: false, ...over })
const category = (over: Partial<AddCategory>): AddCategory => ({ id: 'wine', name: 'Wine', parentId: null, ageRestricted: true, usualPreset: null, active: true, ...over })

describe('useBarPresetWords', () => {
  it('names a built-in preset from the catalogue and the theatre\'s own by its sizes', () => {
    stubApp(null)
    const { presetName, presetHint } = useBarPresetWords()
    expect(presetName(preset({ id: 'builtin:draught', builtIn: true, name: null }))).toBe('bar.presets.draught.name')
    expect(presetHint(preset({ id: 'builtin:draught', builtIn: true, name: null }))).toBe('bar.presets.draught.description')
    expect(presetName(preset({}))).toBe('Wine')
    expect(presetHint(preset({}))).toBe('175 ml, Bottle')
  })
})

describe('usualPresetOf', () => {
  it('takes a category\'s own usual preset, else its parent\'s', () => {
    const parent = category({ id: 'drinks', usualPreset: 'builtin:draught' })
    const all = [parent, category({ parentId: 'drinks' }), category({ id: 'red', usualPreset: 'own' })]
    expect(usualPresetOf(all, all[1])).toBe('builtin:draught')
    expect(usualPresetOf(all, all[2])).toBe('own')
    expect(usualPresetOf(all, category({ id: 'loose' }))).toBeNull()
    expect(usualPresetOf(all, undefined)).toBeNull()
  })
})

describe('ageChoice and ageRestrictedOf', () => {
  it('follows the category unless the preset says otherwise', () => {
    expect(ageChoice(null, undefined)).toBe('category')
    expect(ageChoice(preset({ ageRestricted: null }), category({}))).toBe('category')
    expect(ageChoice(preset({ ageRestricted: true }), category({ ageRestricted: true }))).toBe('category')
    expect(ageChoice(preset({ ageRestricted: false }), category({ ageRestricted: true }))).toBe('no')
    expect(ageChoice(preset({ ageRestricted: true }), undefined)).toBe('yes')
    expect([ageRestrictedOf('category'), ageRestrictedOf('yes'), ageRestrictedOf('no')]).toEqual([null, true, false])
  })
})
