// Redacting a person erased from someone else's messages (decision "Mentions of a person erased").
import { describe, expect, it } from 'vitest'
import { redactJson, redactor } from '../../server/identity/mentions'

const redact = redactor(['Rosalind Quaile', 'ros@example.org'], 'a former member')

describe('redacting mentions of a person erased', () => {
  it('replaces whole-word mentions in any case, and leaves a longer word that starts the same', () => {
    expect(redact('From ROSALIND QUAILE, not Rosalind Quailes or Rosalind Quaile-Smith.')).toBe('From a former member, not Rosalind Quailes or Rosalind Quaile-Smith.')
    expect(redact('Rosalind Quaile\'s claim')).toBe('a former member\'s claim')
  })

  it('treats an address as one word, dots and all', () => {
    expect(redact('Write to ros@example.org. Not xros@example.org, a.ros@example.org or ros@example.org.uk')).toBe('Write to a former member. Not xros@example.org, a.ros@example.org or ros@example.org.uk')
  })

  it('reaches every string inside JSON and leaves other values alone', () => {
    expect(redactJson({ who: 'Rosalind Quaile', lines: ['To Rosalind Quaile', 2, null], nested: { ok: true } }, redact))
      .toEqual({ who: 'a former member', lines: ['To a former member', 2, null], nested: { ok: true } })
  })
})
