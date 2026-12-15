// K1 with Gift Aid: a campaign that counts Gift Aid adds it, at the rate, on gifts that are eligible or
// claimed; one that does not, and gifts with no Gift Aid, add nothing.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import { getCampaign } from '../../server/campaigns'
import { openCampaigns } from '../../server/support'
import { campaignRaised } from '../../server/donation-measures'

const NOV_30 = Date.UTC(2026, 10, 30, 12) // not-policy: a test's moment
let fund = ''
let reference = 9300 // not-policy: a test's first gift reference

async function campaign(slug: string, countGiftAid: boolean): Promise<string> {
  const id = newId('gcp')
  await env.DB.prepare(`INSERT INTO fundraising_campaigns (id, slug, title, summary, fund_id, currency, opens_at, state, show_total, count_gift_aid, created_by, created_at, updated_at)
    VALUES (?, ?, ?, 'A campaign', ?, 'GBP', ?, 'open', 1, ?, 'acc_lead', ?, ?)`).bind(id, slug, slug, fund, NOV_30 - 1000, countGiftAid ? 1 : 0, NOV_30, NOV_30).run()
  return id
}
async function gift(campaignId: string, amountMinor: number, giftAid: string, refundedMinor = 0): Promise<void> {
  reference += 1
  await env.DB.prepare(`INSERT INTO fundraising_donations (id, reference, contact_email, amount_minor, refunded_minor, currency, fund_id, campaign_id, channel, state, gift_aid, received_on, created_at, updated_at)
    VALUES (?, ?, 'someone@example.org', ?, ?, 'GBP', ?, ?, 'online', 'received', ?, '2026-11-30', ?, ?)`)
    .bind(newId('gdn'), `G-${reference}`, amountMinor, refundedMinor, fund, campaignId, giftAid, NOV_30, NOV_30).run()
}

let counts = ''
let ignores = ''
beforeAll(async () => {
  setClock(NOV_30)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { confirm: true })
    await unit.commit()
  })
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit.view())
    await unit.commit()
  })
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  counts = await campaign('counts', true)
  ignores = await campaign('ignores', false)
  for (const id of [counts, ignores]) {
    await gift(id, 10000, 'eligible')
    await gift(id, 4000, 'claimed', 1000)
    await gift(id, 2000, 'none')
  }
})

describe('raised with Gift Aid (K1)', () => {
  it('adds Gift Aid on eligible and claimed gifts, less refunds, only where the campaign counts it', async () => {
    expect((await inContext(() => getCampaign({ id: counts })))!.raisedMinor).toBe(15000 + 2500 + 750)
    expect((await inContext(() => getCampaign({ id: ignores })))!.raisedMinor).toBe(15000)
    const open = await inContext(() => openCampaigns())
    expect(Object.fromEntries(open.map(c => [c.slug, c.progress?.raisedMinor]))).toEqual({ counts: 18250, ignores: 15000 })
  })

  it('follows the rate setting', async () => {
    await inContext(async () => {
      const unit = createUnit()
      await changeSetting(unit.view(), 'fundraising.gift-aid.rate-percent', 20, { reason: 'A test of the rate' })
      await unit.commit()
    })
    expect((await inContext(() => getCampaign({ id: counts })))!.raisedMinor).toBe(15000 + 2000 + 600)
  })

  it('counts the same in the campaign-raised figure for Reports', async () => {
    const answer = await inContext(() => campaignRaised({ from: '2026-11-01', to: '2026-11-30', by: [] } as never))
    expect(answer).not.toBe('unsupported')
    const total = (answer as { rows: { value: number }[] }).rows.reduce((s, r) => s + r.value, 0)
    expect(total).toBe(15000 + 2000 + 600 + 15000)
  })
})
