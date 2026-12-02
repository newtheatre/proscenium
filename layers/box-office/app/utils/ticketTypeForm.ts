// The ticket type dialog's form, and the body it sends. A type with requirements is checked again
// at the door unless the seller clears the box (part 5); a type a module keeps sends none of its rules.
export type TicketTypeChannel = 'all' | 'desk' | 'online'

export interface TicketTypeFormState {
  name: string
  kind: 'standard' | 'concession'
  channel: TicketTypeChannel
  taxCode: string | null
  proofNote: string
  requirementRefs: string[]
  maxPerHolder: number
  recheckAtEntry: boolean
  active: boolean
}

export const ticketTypeForm = (): TicketTypeFormState => ({ name: '', kind: 'standard', channel: 'all', taxCode: null, proofNote: '', requirementRefs: [], maxPerHolder: 1, recheckAtEntry: true, active: true })

/** The form as it stood for a type, so a change can be put back. */
export const ticketTypeFormOf = (type: { name: string, kind: string, channel: TicketTypeChannel, taxCode: string | null, proofNote: string | null, requirementRefs: string[], maxPerHolder: number, recheckAtEntry: boolean, active: boolean }): TicketTypeFormState => ({
  name: type.name, kind: type.kind === 'concession' ? 'concession' : 'standard', channel: type.channel, taxCode: type.taxCode, proofNote: type.proofNote ?? '', requirementRefs: [...type.requirementRefs], maxPerHolder: type.maxPerHolder, recheckAtEntry: type.recheckAtEntry, active: type.active,
})

export function ticketTypeBody(f: TicketTypeFormState, how: { managed: boolean, taxRegistered: boolean }) {
  const common = { name: f.name.trim(), channel: f.channel, proofNote: f.proofNote.trim() || null, ...(how.taxRegistered ? { taxCode: f.taxCode } : {}) }
  if (how.managed) return common
  return { ...common, kind: f.kind, requirementRefs: f.requirementRefs, ...(f.requirementRefs.length ? { maxPerHolder: f.maxPerHolder, recheckAtEntry: f.recheckAtEntry } : {}) }
}
