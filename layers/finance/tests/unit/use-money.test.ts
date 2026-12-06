// Money on the money screens is written in the theatre's language, not always in British English.
import { computed, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMoneyText } from '../../../core/app/composables/useMoneyText'
import { useMoney } from '../../app/composables/useMoney'

afterEach(() => vi.unstubAllGlobals())

function theatre(language: string, currency: string) {
  const settings = ref({ 'core.locale.language': { value: language }, 'core.locale.currency': { value: currency } })
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useT', () => ({ t: (key: string) => key }))
  vi.stubGlobal('usePublicSettings', () => ({ data: settings }))
  vi.stubGlobal('useDates', () => ({ language: computed(() => settings.value['core.locale.language'].value) }))
  vi.stubGlobal('useMoneyText', useMoneyText)
}

describe('useMoney', () => {
  it('writes an amount in the theatre\'s language and currency', async () => {
    theatre('de-DE', 'EUR')
    const { money, signed, toMinor } = await useMoney()
    expect(money(1250)).toBe(new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(12.5))
    expect(signed(1250)).toBe(`+${money(1250)}`)
    expect(toMinor(12.5)).toBe(1250)
  })

  it('reads pounds and pence for a British theatre', async () => {
    theatre('en-GB', 'GBP')
    const { money } = await useMoney()
    expect(money(1250)).toBe('£12.50')
    expect(money(-500, 'GBP')).toBe('-£5.00')
  })
})
