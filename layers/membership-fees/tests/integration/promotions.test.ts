// A promotion on a membership fee (the unified promotions design, slice 6): an offer that applies on
// its own, or a code typed on joining, comes off the charge, which keeps the saving. The member pays
// the rest. An offer that would leave nothing to pay is refused rather than making the fee free.
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit } from '#kit'
import { inContext, keptOff, rows, setModule } from '../../../../tests/integration/helpers'
import { applicant, req } from '../../../membership/tests/integration/stage'
import { createPromotion } from '../../../promotions/server/promotions'
import { membership, paid, pay, ready } from './stage'

beforeAll(async () => {
  await ready()
  await setModule('promotions', true)
})

let made = 0
async function promotion(schemeId: string, fields: Record<string, unknown>): Promise<string> {
  const code = `FEE${++made}`
  await inContext(async () => {
    const unit = createUnit()
    await createPromotion(unit.view(), { name: code, label: code, trigger: 'code', effect: 'amount_off', value: 500, codes: [{ code }], targets: [{ role: 'applies', kind: 'membership-fees.fee', scope: { schemeId } }], ...fields }, null)
    await unit.commit()
  })
  return code
}
const chargeOf = async (membershipId: string) => (await rows<Record<string, number>>('SELECT amount_minor, discount_minor, promo_redemption_id IS NOT NULL AS kept FROM membership_fees_charges WHERE membership_id = ?', membershipId))[0]
const join = (schemeId: string, who: Awaited<ReturnType<typeof applicant>>, promoCode?: string) => req('POST', `/api/membership/schemes/${schemeId}/join`, promoCode ? { promoCode } : {}, who)

describe('a promotion on a membership fee', () => {
  it.skipIf(keptOff('promotions'))('takes an offer on its own off the joining fee, and the member pays the rest', async () => {
    const id = await paid()
    await promotion(id, { trigger: 'automatic', codes: [], effect: 'percent_off', value: 2000 })
    const who = await applicant('Offered A Fee')
    const joined = await join(id, who)
    expect(joined.body, JSON.stringify(joined.body)).toMatchObject({ pending: true, waiting: 'payment', amountMinor: 800 })
    const m = joined.body.membershipId as string
    expect(await chargeOf(m)).toEqual({ amount_minor: 800, discount_minor: 200, kept: 1 })
    expect((await pay(m, who)).answer).toMatchObject({ settled: true })
    expect(await membership(m)).toMatchObject({ state: 'active' })
  })

  it.skipIf(keptOff('promotions'))('takes a code typed on joining, and refuses one that is not for this scheme', async () => {
    const id = await paid()
    const code = await promotion(id, {})
    const other = await paid()
    expect((await join(other, await applicant('Wrong Scheme'), code)).body.code).toBe('promotions.code.no-items')
    const joined = await join(id, await applicant('Right Scheme'), code.toLowerCase())
    expect(joined.body, JSON.stringify(joined.body)).toMatchObject({ amountMinor: 500 })
    expect(await chargeOf(joined.body.membershipId)).toEqual({ amount_minor: 500, discount_minor: 500, kept: 1 })
  })

  it.skipIf(keptOff('promotions'))('refuses an offer that would leave nothing to pay', async () => {
    const id = await paid()
    const code = await promotion(id, { effect: 'percent_off', value: 10000 })
    expect((await join(id, await applicant('Wants It Free'), code)).body.code).toBe('membership-fees.charge.free')
  })
})
