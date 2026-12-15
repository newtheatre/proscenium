// PP-08: both call templates pass forms' own checks, so New form offers them.
import { describe, expect, it } from 'vitest'
import { templateFaults } from '../../../forms/shared/templates'
import call from '../../server/contributions/forms.template/call'
import festival from '../../server/contributions/forms.template/festival-call'

describe('the call templates', () => {
  it.each([call, festival])('$key passes forms\' checks', (template) => {
    expect(templateFaults(template, 'programme-planning')).toEqual([])
  })

  it('lets a season\'s call shortlist proposals and invite some to pitch, deciding from either (PP-35)', () => {
    const { stages, transitions } = call.definition.workflow
    expect(stages.map(s => s.name)).toEqual(['Received', 'Being considered', 'Shortlisted', 'Invited to pitch', 'Changes asked for', 'Accepted', 'Not this time'])
    const moves = (from: string) => transitions.filter(t => t.from === from).map(t => `${t.key} ${t.to}`)
    expect(moves('considering')).toEqual(expect.arrayContaining(['shortlist shortlisted', 'accept accepted', 'decline declined', 'return returned']))
    expect(moves('shortlisted')).toEqual(['invite pitch', 'accept_shortlisted accepted', 'decline_shortlisted declined'])
    expect(moves('pitch')).toEqual(['accept_pitch accepted', 'decline_pitch declined'])
    expect(transitions.filter(t => t.to === 'accepted').every(t => t.actions?.[0]?.action === 'programme-planning.accept-entry')).toBe(true)
  })

  it('keeps a festival\'s call to its first stages', () => {
    expect(festival.definition.workflow.stages.map(s => s.key)).toEqual(['received', 'considering', 'returned', 'accepted', 'declined'])
  })
})
