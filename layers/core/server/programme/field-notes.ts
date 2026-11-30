// Other modules' notes under the fields of one of core's records (core.field-note), by field. A
// contributor that fails adds nothing, never breaks the page.
import { usePoint } from '#kit'
import type { FieldNote, FieldNoteText } from '../points/field-note'

export async function fieldNotesFor(record: string, id: string): Promise<Record<string, FieldNoteText[]>> {
  const notes: Record<string, FieldNoteText[]> = {}
  for (const { value } of await usePoint<FieldNote>('core.field-note')) {
    if (value.record !== record) continue
    const text = await value.note(id).catch(() => null)
    if (text) (notes[value.field] ??= []).push(text)
  }
  return notes
}
