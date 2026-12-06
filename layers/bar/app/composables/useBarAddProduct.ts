// Adding a product from a preset (Bar specification, tab 10): the kinds of product and the form they fill.

export interface PresetSize { name: string, measure: string | null }
export interface Preset { id: string, builtIn: boolean, name: string | null, sizes: PresetSize[], groupIds: string[], groupNames: string[], ageRestricted: boolean | null, mixer: boolean }
export interface AddCategory { id: string, name: string, parentId: string | null, ageRestricted: boolean, usualPreset: string | null, active: boolean }
export interface AddList { id: string, name: string, standard: boolean, active: boolean }
export interface AddGroup { id: string, name: string, active: boolean }
export type AddAge = 'category' | 'yes' | 'no'
export interface AddSize { name: string, amountMinor: number | null }
export interface AddForm { name: string, categoryId: string, age: AddAge, sizes: AddSize[], groupIds: string[], mixer: boolean }

/** A preset's name and the line under it: a built-in's from the translations, the theatre's own from its sizes. */
export function useBarPresetWords() {
  const { t } = useT()
  const presetName = (p: Preset) => p.builtIn ? t(`bar.presets.${p.id.slice('builtin:'.length)}.name`) : p.name!
  const presetHint = (p: Preset) => p.builtIn ? t(`bar.presets.${p.id.slice('builtin:'.length)}.description`) : p.sizes.map(s => s.name).join(', ')
  return { presetName, presetHint }
}

/** A category's usual preset, or its parent's when it has none of its own. */
export function usualPresetOf(categories: AddCategory[], c: AddCategory | undefined): string | null {
  if (!c) return null
  return c.usualPreset ?? categories.find(p => p.id === c.parentId)?.usualPreset ?? null
}

/** The preset's age check where it differs from the category's; otherwise the product follows the category. */
export function ageChoice(preset: Preset | null, category: AddCategory | undefined): AddAge {
  if (!preset || preset.ageRestricted === null) return 'category'
  if (category && preset.ageRestricted === category.ageRestricted) return 'category'
  return preset.ageRestricted ? 'yes' : 'no'
}

/** The ageRestricted field a form's age choice sends: null follows the category. */
export const ageRestrictedOf = (age: AddAge) => age === 'category' ? null : age === 'yes'
