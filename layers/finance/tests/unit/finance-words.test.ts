// A kind of posting has a catalogue word on its own and one for inside a sentence, so no screen
// lowercases a label, which breaks for a language whose nouns keep their capitals.
import { computed } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { translate } from '../../../core/app/utils/translate'
import { useFinanceWords } from '../../app/composables/useFinanceWords'
import { ledgerList } from '../../shared/lists'

afterEach(() => vi.unstubAllGlobals())

describe('useFinanceWords', () => {
  it('names every kind of posting as a label and inside a sentence, each from the catalogue', () => {
    vi.stubGlobal('useT', () => ({ t: translate }))
    vi.stubGlobal('useDates', () => ({ language: computed(() => 'en-GB') }))
    const words = useFinanceWords()
    for (const { value } of ledgerList.filters.kind.options) {
      expect(words.kind(value)).not.toBe(`finance.screens.ledger.kinds.${value}`)
      expect(words.kindInSentence(value)).not.toBe(`finance.screens.ledger.kind-in-sentence.${value}`)
    }
    expect(words.kind('cash_variance')).toBe('Cash over or short')
    expect(words.kindInSentence('cash_variance')).toBe('cash over or short')
    expect(words.kindInSentence('fee')).toBe('provider fee')
  })
})
