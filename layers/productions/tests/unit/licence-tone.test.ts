// A licence's state as a badge tone, shared by the Rights tab and the console's Licences list.
import { describe, expect, it } from 'vitest'
import { LICENCE_STATES } from '../../shared/rights'
import { licenceTone } from '../../app/utils/licenceTone'

describe('licenceTone', () => {
  it('is green once secured, amber to apply for and red when refused', () => {
    expect(['granted', 'not-needed', 'held-by-company'].map(s => licenceTone(s as never))).toEqual(['success', 'success', 'success'])
    expect(licenceTone('to-apply')).toBe('warning')
    expect(licenceTone('applied')).toBe('info')
    expect(licenceTone('refused')).toBe('danger')
    expect(licenceTone('withdrawn')).toBe('neutral')
  })
  it('has a tone for every state', () => {
    for (const s of LICENCE_STATES) expect(licenceTone(s)).toBeTruthy()
  })
})
