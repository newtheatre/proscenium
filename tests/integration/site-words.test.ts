// siteWords() reads each module's whole catalogue, as the app does: i18n/en-GB.json and every part
// in i18n/en-GB/, so a key kept in a part never reaches a person as the raw key.
import { describe, expect, it } from 'vitest'
import { siteWords } from '#kit'

const parts = import.meta.glob<Record<string, string>>('../../layers/*/i18n/en-GB/*.json', { eager: true, import: 'default' })

describe('siteWords', () => {
  it('words a ready-made report kept in a catalogue part, as the audit log and schedule emails name it', () => {
    expect(siteWords()('membership.ready-made.year')).toBe('Membership')
  })

  it('answers every key in every module\'s catalogue parts', () => {
    const say = siteWords()
    const missing = Object.values(parts).flatMap(catalogue => Object.keys(catalogue)).filter(key => say(key) === key)
    expect(missing).toEqual([])
  })
})
