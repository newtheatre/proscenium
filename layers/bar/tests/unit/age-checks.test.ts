// How the refusals register says an outcome and an ID shown, with Nuxt's auto-imports stood in for.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { barAgeCheckOutcomeTone, useBarAgeCheckWords } from '../../app/composables/useBarAgeChecks'

afterEach(() => vi.unstubAllGlobals())

describe('useBarAgeCheckWords', () => {
  it('names an outcome and an ID type from the catalogue', () => {
    stubApp(null)
    const { outcomeLabel, idTypeLabel } = useBarAgeCheckWords()
    expect(outcomeLabel('refused')).toBe('bar.screens.age-checks.outcome.refused')
    expect(idTypeLabel('passport')).toBe('bar.desk.id-types.passport')
  })
})

describe('barAgeCheckOutcomeTone', () => {
  it('gives every outcome a status tone, a refusal standing out and an ID seen marked done', () => {
    expect(barAgeCheckOutcomeTone('refused')).toBe('warning')
    expect(barAgeCheckOutcomeTone('id_checked')).toBe('success')
    expect(barAgeCheckOutcomeTone('not_needed')).toBe('neutral')
    expect(barAgeCheckOutcomeTone('self_attested')).toBe('neutral')
  })
})
