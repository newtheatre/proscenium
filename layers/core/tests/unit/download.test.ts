// The name a download is saved under: the one its Content-Disposition header gives.
import { describe, expect, it } from 'vitest'
import { fileName } from '../../app/composables/useDownload'

describe('a download\'s file name', () => {
  it('is the one the header gives, quoted or not', () => {
    expect(fileName('attachment; filename="audit-log.csv"')).toBe('audit-log.csv')
    expect(fileName('attachment; filename=subscribers.csv')).toBe('subscribers.csv')
    expect(fileName('attachment; filename*=UTF-8\'\'donations.csv')).toBe('donations.csv')
  })

  it('is left to the caller when the header names none', () => {
    expect(fileName(null)).toBeUndefined()
    expect(fileName('inline')).toBeUndefined()
  })
})
