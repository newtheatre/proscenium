// A slot's page (part 17): the console or Admin address of the host's page for one of its records,
// with `{subject}` where the record goes and nothing else to fill in, so a place can link back.
export const SLOT_PATH = /^\/(?:console|admin)\/(?:[^{}\s]|\{subject\})*$/
const SUBJECT = '{subject}'
const EVERY = '*'

/** The page for one place: none when the slot gives none, or when it needs a record and the place is on every record. */
export function slotPath(to: string | undefined, subject: string): string | null {
  if (!to) return null
  if (!to.includes(SUBJECT)) return to
  return subject === EVERY ? null : to.replaceAll(SUBJECT, encodeURIComponent(subject))
}
