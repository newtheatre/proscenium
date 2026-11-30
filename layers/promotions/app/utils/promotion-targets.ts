// What a promotion applies to, or needs in the sale too, as the form holds it. A kind's pickers
// come from the selling module; a child picker (a show's performances) offers only its parent's.
export type PromotionScope = Record<string, string>
export interface PromotionField { id: string, label: string, options: { value: string, label: string, parent?: string }[], parent?: string, needsParent?: boolean }
export interface PromotionKind { kind: string, label: string, fields: PromotionField[] }
export interface PromotionFormTarget { kind: string, scope: PromotionScope, quantity: number }

/** The picker value for "any", which is left out of what is saved. */
export const ANY_IN_SCOPE = '__any'

/** The pickers to show: a child shows once its parent is picked. */
export function shownFields(kind: PromotionKind | undefined, x: PromotionFormTarget): PromotionField[] {
  return (kind?.fields ?? []).filter(f => !f.needsParent || (f.parent && x.scope[f.parent] && x.scope[f.parent] !== ANY_IN_SCOPE))
}

/** A picker's options, narrowed to its parent's pick, after "any". */
export function fieldOptions(x: PromotionFormTarget, f: PromotionField, any: string): { value: string, label: string }[] {
  const parent = f.parent ? x.scope[f.parent] : undefined
  const within = parent && parent !== ANY_IN_SCOPE ? f.options.filter(o => !o.parent || o.parent === parent) : f.options
  return [{ value: ANY_IN_SCOPE, label: any }, ...within]
}

/** Picks a value, clearing the children it no longer allows. */
export function pickInScope(kind: PromotionKind | undefined, x: PromotionFormTarget, f: PromotionField, value: string): void {
  const gone = new Set((kind?.fields ?? [])
    .filter(child => child.parent === f.id && (value === ANY_IN_SCOPE || !child.options.some(o => o.value === x.scope[child.id] && (!o.parent || o.parent === value))))
    .map(child => child.id))
  x.scope = Object.fromEntries([...Object.entries(x.scope).filter(([id]) => !gone.has(id)), [f.id, value]])
}

/** The narrowing as saved: only what was picked. */
export const savedScope = (scope: PromotionScope): PromotionScope => Object.fromEntries(Object.entries(scope).filter(([, v]) => v && v !== ANY_IN_SCOPE))
