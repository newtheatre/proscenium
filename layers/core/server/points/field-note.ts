// Contract for core.field-note: a module's short note under a field on one of core's records, such as
// a production's company name that another module keeps in step. Shown as the field's help.
export interface FieldNoteText {
  /** A translation key, with the values it names. */
  key: string
  params?: Record<string, string>
}

export interface FieldNote {
  /** The record type, such as `core.production`. */
  record: string
  /** The field on that record's form, such as `companyName`. */
  field: string
  /** The note for this record, or null when it has none. */
  note: (id: string) => Promise<FieldNoteText | null>
}
