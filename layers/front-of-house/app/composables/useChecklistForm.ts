// A front-of-house checklist as Admin › Checklists edits it: its items in order, each a tick or a reading.

export type ChecklistMoment = 'pre-show' | 'post-show' | 'other'
export interface ChecklistItem { id?: string, label: string, help: string | null, kind: 'tick' | 'reading', unit: string | null, required: boolean }
/** An item in the form: its unit typed as text, and a key of its own for dragging. */
export type ChecklistFormItem = Omit<ChecklistItem, 'unit'> & { unit: string, key: string }
export interface Checklist { id: string, name: string, moment: ChecklistMoment, venueId: string | null, dutyId: string | null, archivedAt: number | null, items: ChecklistItem[] }
export interface ChecklistForm { name: string, moment: ChecklistMoment, venueId: string, dutyId: string, items: ChecklistFormItem[] }

/** "Any venue" and "any duty" in the pickers, sent as nothing. */
export const ANY_CHECKLIST_PLACE = 'any'
/** Admin › Checklists; a list's own page is under it, and `new` is the page for adding one. */
export const CHECKLISTS_ADDRESS = '/admin/modules/front-of-house/checklists'

// A row's own key for dragging: its id once saved, made here until then.
export const blankChecklistItem = (): ChecklistFormItem => ({ key: crypto.randomUUID(), label: '', help: null, kind: 'tick', unit: '', required: true })

/** The form for a checklist, or a new one with a single empty item. */
export function checklistForm(list?: Checklist): ChecklistForm {
  if (!list) return { name: '', moment: 'pre-show', venueId: ANY_CHECKLIST_PLACE, dutyId: ANY_CHECKLIST_PLACE, items: [blankChecklistItem()] }
  return { name: list.name, moment: list.moment, venueId: list.venueId ?? ANY_CHECKLIST_PLACE, dutyId: list.dutyId ?? ANY_CHECKLIST_PLACE, items: list.items.map(i => ({ ...i, key: i.id ?? crypto.randomUUID(), unit: i.unit ?? '' })) }
}

/** The checklist as the server takes it: items with no words are left out, and a tick has no unit. */
export function checklistBody(f: ChecklistForm) {
  return {
    name: f.name.trim(),
    moment: f.moment,
    venueId: f.venueId === ANY_CHECKLIST_PLACE ? null : f.venueId,
    dutyId: f.dutyId === ANY_CHECKLIST_PLACE ? null : f.dutyId,
    items: f.items.filter(i => i.label.trim()).map(i => ({ ...(i.id ? { id: i.id } : {}), label: i.label.trim(), help: i.help?.trim() || null, kind: i.kind, unit: i.kind === 'reading' ? i.unit.trim() || null : null, required: i.required })),
  }
}

/** Moves an item in place; a move past either end, or onto itself, does nothing. */
export function moveChecklistItem(items: ChecklistFormItem[], from: number, to: number) {
  if (to < 0 || to >= items.length || from === to) return
  items.splice(to, 0, ...items.splice(from, 1))
}

/** Whether the form would save something other than the list it opened with (nothing typed yet is no change). */
export function checklistChanged(f: ChecklistForm, list?: Checklist): boolean {
  return JSON.stringify(checklistBody(f)) !== JSON.stringify(checklistBody(checklistForm(list)))
}
