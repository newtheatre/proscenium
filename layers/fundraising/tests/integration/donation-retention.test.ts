// Donors' details on gifts (fundraising.retention.donations, E1, E2): they go once the retention has
// passed since the gift was received, and a gift claimed for Gift Aid keeps them until the Gift Aid
// retention has passed after its accounting year too. Amounts and Gift Aid status stay.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import sweepTask from '../../server/tasks/sweep-retention'

const NOV_24 = Date.UTC(2026, 10, 24, 12) // not-policy: a test's moment
const YEARS_10 = '3650d' // not-policy: the longest Gift Aid retention, so a claimed gift is held

async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}

let fund = ''
let reference = 7000 // not-policy: a test's first gift reference

async function gift(receivedOn: string | null, giftAid: 'none' | 'claimed', state = 'received'): Promise<string> {
  const id = newId('gdn')
  reference += 1
  const made = receivedOn ? Date.parse(`${receivedOn}T12:00:00Z`) : Date.UTC(2019, 5, 1, 12) // not-policy: a test's moment
  await env.DB.prepare(`INSERT INTO fundraising_donations (id, reference, contact_email, donor_name, acknowledge_as, message, show_amount, amount_minor, currency, fund_id, channel, state, received_on, gift_aid, created_at, updated_at)
    VALUES (?, ?, 'ada@example.org', 'Ada Lovelace', 'Ada', 'For the roof', 1, 5000, 'GBP', ?, 'online', ?, ?, ?, ?, ?)`)
    .bind(id, `G-${reference}`, fund, state, receivedOn, giftAid, made, made).run()
  return id
}
const details = async (id: string) => (await rows<Record<string, unknown>>(
  'SELECT contact_email, donor_name, acknowledge_as, message, show_amount, amount_minor, gift_aid FROM fundraising_donations WHERE id = ?', id))[0]!
const sweep = () => commit(unit => sweepTask(unit))
const CLEARED = { contact_email: null, donor_name: null, acknowledge_as: null, message: null, show_amount: null, amount_minor: 5000 }

beforeAll(async () => {
  setClock(NOV_24)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
})

describe('retention.donations: a donor\'s details on a gift', () => {
  it('go once seven years have passed since the gift, and stay on a younger one', async () => {
    const old = await gift('2019-06-01', 'none')
    const young = await gift('2020-06-01', 'none')
    const abandoned = await gift(null, 'none', 'abandoned')
    await sweep()
    expect(await details(old)).toMatchObject({ ...CLEARED, gift_aid: 'none' })
    expect(await details(abandoned)).toMatchObject(CLEARED)
    expect(await details(young)).toMatchObject({ contact_email: 'ada@example.org', donor_name: 'Ada Lovelace' })
    expect(await rows("SELECT 1 FROM core_audit WHERE action = 'erase' AND detail LIKE '%donorDetails%'")).toHaveLength(1)
  })

  it('stay on a claimed gift until the Gift Aid retention has passed after its accounting year', async () => {
    await commit(unit => changeSetting(unit, 'fundraising.retention.gift-aid', YEARS_10, { confirm: true }))
    const claimed = await gift('2019-06-02', 'claimed')
    await sweep()
    expect(await details(claimed)).toMatchObject({ contact_email: 'ada@example.org', gift_aid: 'claimed' })
    await commit(unit => changeSetting(unit, 'fundraising.retention.gift-aid', null, { reset: true, confirm: true }))
    await sweep()
    expect(await details(claimed)).toMatchObject({ ...CLEARED, gift_aid: 'claimed' })
  })
})
