// A refusal's field problems are shown beside each field: never a code nobody can read.
import { describe, expect, it } from 'vitest'
import { fieldErrors } from '../../app/utils/refusal'

const reason = 'That is not the setup code.'

describe('fieldErrors', () => {
  it('translates a field problem that is a key with a message', () => {
    expect(fieldErrors({ reason, fields: { setupCode: 'core.setup.setup-code-needed' } })).toEqual([{ name: 'setupCode', message: 'Type the setup code.' }])
  })

  it('shows the refusal\'s reason for a key with no message or a bare word', () => {
    expect(fieldErrors({ reason, fields: { setupCode: 'core.setup.no-such-message-here', needs: 'invalid', file: 'too-large' } }).map(e => e.message)).toEqual([reason, reason, reason])
  })

  it('keeps a field problem written as a sentence', () => {
    expect(fieldErrors({ reason, fields: { date: 'Choose a later date.' } })).toEqual([{ name: 'date', message: 'Choose a later date.' }])
  })

  it('keeps the value when there is no reason to fall back on', () => {
    expect(fieldErrors({ fields: { needs: 'invalid' } })).toEqual([{ name: 'needs', message: 'invalid' }])
  })
})
