// The ticket type dialog's form (part 5, "Checking again at entry"): a type with requirements is
// checked again at the door unless the box is cleared, and the choice is sent and read back.
import { describe, expect, it } from 'vitest'
import { ticketTypeBody, ticketTypeForm, ticketTypeFormOf } from '../../app/utils/ticketTypeForm'

describe('the ticket type form', () => {
  it('starts with checking again at the door on', () => {
    expect(ticketTypeForm().recheckAtEntry).toBe(true)
  })

  it('sends the choice with the requirements, and not without them', () => {
    const form = { ...ticketTypeForm(), name: ' Member ', requirementRefs: ['seats:member'], maxPerHolder: 2, recheckAtEntry: false }
    expect(ticketTypeBody(form, { managed: false, taxRegistered: false })).toEqual({ name: 'Member', channel: 'all', proofNote: null, kind: 'standard', requirementRefs: ['seats:member'], maxPerHolder: 2, recheckAtEntry: false })
    expect(ticketTypeBody({ ...form, requirementRefs: [] }, { managed: false, taxRegistered: false })).toEqual({ name: 'Member', channel: 'all', proofNote: null, kind: 'standard', requirementRefs: [] })
    // A type a module keeps follows the module's rules: none of them is sent.
    expect(ticketTypeBody(form, { managed: true, taxRegistered: false })).toEqual({ name: 'Member', channel: 'all', proofNote: null })
  })

  it('reads the choice back from a type, so a change can be put back', () => {
    const type = { name: 'Member', kind: 'standard' as const, channel: 'all' as const, taxCode: null, proofNote: null, requirementRefs: ['seats:member'], maxPerHolder: 1, recheckAtEntry: false, active: true }
    expect(ticketTypeFormOf(type)).toMatchObject({ requirementRefs: ['seats:member'], recheckAtEntry: false })
  })
})
