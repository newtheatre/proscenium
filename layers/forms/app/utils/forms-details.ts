// The builder's details panel: what its parts share in working out an edit, kept apart from the screen.
import { CHOICE_TYPES, keyFrom } from '../../shared/builder/edit'
import { RULES_FOR, type Definition, type Question, type QuestionType, type Route, type Rule, type RuleName } from '../../shared/engine'

export const FORMS_MEGABYTE = 1024 * 1024 // not-policy: unit of size; a file's largest size is kept in bytes and set in megabytes

/** What a text box gave back, as a string. */
export const formsText = (v: unknown): string => String(v ?? '')
/** An export name as the author types it: lower case, with anything but letters, digits and _ made _. */
export const formsKeyText = (v: unknown): string => formsText(v).toLowerCase().replace(/[^a-z\d_]/g, '_')

/** Gives a question a new label; its export name follows until it is published or the author writes their own. */
export function formsRelabel(def: Definition, q: Question, label: string, published: boolean) {
  const follows = !published && q.key === keyFrom(def, q.label || q.type.replace(/\W+/g, '_'), q.id)
  q.label = label
  if (follows) q.key = keyFrom(def, label || q.type.replace(/\W+/g, '_'), q.id)
}

/** Changes a question's type, keeping what still applies and dropping what does not. */
export function formsRetype(q: Question, type: QuestionType) {
  q.type = type
  if (CHOICE_TYPES.includes(type)) q.options ??= [{ id: 'o1', label: '' }, { id: 'o2', label: '' }]
  else Reflect.deleteProperty(q, 'options')
  if (!['choice.single', 'choice.multiple', 'choice.dropdown'].includes(type)) Reflect.deleteProperty(q, 'allowOther')
  if (!['choice.dropdown', 'record'].includes(type)) Reflect.deleteProperty(q, 'multiple')
  if (type !== 'record') for (const key of ['source', 'peopleInvolved', 'openSearch'] as const) Reflect.deleteProperty(q, key)
  rescale(q, type)
  q.validation = q.validation?.filter(r => RULES_FOR[r.rule].includes(type))
  if (!q.validation?.length) Reflect.deleteProperty(q, 'validation')
}
function rescale(q: Question, type: QuestionType) {
  if (type === 'rating') q.scale = { max: q.scale?.max ?? 5 } // not-policy: five stars to start from
  else if (type === 'scale') q.scale = { min: q.scale?.min ?? 1, max: q.scale?.max ?? 5 } // not-policy: one to five to start from
  else Reflect.deleteProperty(q, 'scale')
}

/** The value a check starts with when the author adds it. */
export const formsStartingRule = (rule: RuleName): Rule['value'] => rule === 'whole' ? undefined : rule === 'pattern' ? 'letters' : rule === 'minDate' || rule === 'maxDate' ? { today: 0 } : rule === 'fileTypes' ? ['.pdf', 'image/*'] : rule === 'maxFileSize' ? 5 * FORMS_MEGABYTE : 1 // not-policy: a starting size an author changes

/** A route's destination as one select value, and back. */
export const formsTargetOf = (r: Route): string => 'page' in r.to ? `page:${r.to.page}` : `ending:${r.to.ending}`
export const formsRouteTarget = (value: string): Route['to'] => value.startsWith('page:') ? { page: value.slice(5) } : { ending: value.slice(7) } // not-policy: the lengths of "page:" and "ending:"

/** Whether a question is never, always or sometimes required. */
export const formsRequiredMode = (q: Question): 'never' | 'always' | 'when' => q.required === true ? 'always' : q.required ? 'when' : 'never'
