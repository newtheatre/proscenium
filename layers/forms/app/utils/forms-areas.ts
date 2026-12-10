// The Forms list filed by area (part 17): stand-alone forms (those in no place) first, then a view
// for each module whose slots hold forms, then All. A search looks through every area, whatever view
// is open, and its matches are grouped by area so each says where it lives.
import type { FormsPlace } from './forms-terms'

/** A place a form holds, with the module that declares the slot (its area) and the host's page for the record. */
export interface FormsUse extends FormsPlace { module: string, to: string | null }
export interface FormsFiled { title: string, slug: string, status: string, uses: FormsUse[] }
export interface FormsGroup<F extends FormsFiled> { id: string, forms: F[] }

export const FORMS_STANDALONE = 'standalone'
export const FORMS_ALL = 'all'

/** The area a form is filed under where every form is listed once: its first place's module, or stand-alone. */
export const formsAreaOf = (form: FormsFiled): string => form.uses[0]?.module ?? FORMS_STANDALONE

/** Whether a form belongs in a view. A form in places in two areas is in both. */
export function formsInView(form: FormsFiled, view: string): boolean {
  if (view === FORMS_ALL) return true
  if (view === FORMS_STANDALONE) return !form.uses.length
  return form.uses.some(u => u.module === view)
}

/**
 * The views worth a tab, in order: stand-alone, each area by its name, then All. None when the forms
 * are all in one of them, since a single tab says nothing. An archived form counts towards a view.
 */
export function formsViews(forms: FormsFiled[], nameOf: (module: string) => string): string[] {
  const areas = [...new Set(forms.flatMap(f => f.uses.map(u => u.module)))]
    .map(id => ({ id, name: nameOf(id) }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(a => a.id)
  const views = [...(forms.some(f => !f.uses.length) ? [FORMS_STANDALONE] : []), ...areas]
  return views.length > 1 ? [...views, FORMS_ALL] : []
}

/** How many forms a view holds that are not archived, for its tab. */
export const formsCount = (forms: FormsFiled[], view: string): number => forms.filter(f => f.status !== 'archived' && formsInView(f, view)).length

/** The forms whose title, address or places (as `placesOf` words them) hold every word searched for. */
export function formsMatching<F extends FormsFiled>(forms: F[], search: string, placesOf: (form: F) => string): F[] {
  const words = search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return forms
  return forms.filter((f) => {
    const text = `${f.title} ${f.slug} ${placesOf(f)}`.toLocaleLowerCase()
    return words.every(w => text.includes(w))
  })
}

/** Forms grouped by the area each is filed under, in the order of `views`; a group with none is left out. */
export function formsGroups<F extends FormsFiled>(forms: F[], views: string[]): FormsGroup<F>[] {
  const order = [...views.filter(v => v !== FORMS_ALL), ...new Set(forms.map(formsAreaOf))]
  return [...new Set(order)]
    .map(id => ({ id, forms: forms.filter(f => formsAreaOf(f) === id) }))
    .filter(g => g.forms.length)
}
