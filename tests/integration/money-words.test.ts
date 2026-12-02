// The kit's money words: minor units in the theatre's language, in its currency unless told another.
import { describe, expect, it } from 'vitest'
import { changeSetting, createUnit, dayInLanguage, moneyFormatter, moneyInWords } from '#kit'
import { inContext } from './helpers'

describe('money in words', () => {
  it('writes minor units in the theatre currency, or the one given, with that currency own digits', async () => {
    expect(await inContext(() => moneyInWords(1250))).toBe('£12.50')
    expect(await inContext(() => moneyInWords(1250, 'EUR'))).toBe('€12.50')
    expect(await inContext(() => moneyInWords(1250, 'JPY'))).toBe('JP¥1,250')
    await inContext(async () => {
      const unit = createUnit()
      await changeSetting(unit.view(), 'core.locale.currency', 'EUR', { reason: 'test' })
      await unit.commit()
    })
    const say = await inContext(() => moneyFormatter())
    expect([say(5), say(123456)]).toEqual(['€0.05', '€1,234.56'])
  })
})

describe('a day in words', () => {
  it('writes a local date in the theatre language, whatever the time zone', async () => {
    expect(await inContext(() => dayInLanguage('2027-03-14'))).toBe('14 March 2027')
  })
})
