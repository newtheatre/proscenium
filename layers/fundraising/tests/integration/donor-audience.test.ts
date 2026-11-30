// Past donors as an audience for Communications (FR-35): who gave, filtered by fund, campaign and
// how recently. Subjects only, one per donor; Communications applies consent and sends.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, usePoint } from '#kit'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import source from '../../server/contributions/communications.audience-source/donors'
import { donorPage } from '../../server/donor-audience'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment

let fund = ''
let building = ''
let reference = 9100 // not-policy: a test's first gift reference

interface Gift { account?: string, email?: string | null, fundId?: string, campaign?: string, on?: string, state?: string }
async function gift(g: Gift): Promise<void> {
  reference += 1
  await env.DB.prepare(`INSERT INTO fundraising_donations (id, reference, account_id, contact_email, amount_minor, currency, fund_id, campaign_id, channel, state, received_on, created_at, updated_at)
    VALUES (?, ?, ?, ?, 1000, 'GBP', ?, ?, 'online', ?, ?, ?, ?)`)
    .bind(newId('gdn'), `G-${reference}`, g.account ?? null, g.email === undefined ? 'someone@example.org' : g.email, g.fundId ?? fund, g.campaign ?? null, g.state ?? 'received', g.on ?? '2026-11-01', NOV_29, NOV_29).run()
}
async function account(id: string): Promise<void> {
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', id, id, NOV_29, NOV_29)
}
const all = (params: Record<string, unknown>) => inContext(async () => {
  const subjects: unknown[] = []
  let cursor: string | null = null
  do {
    const page = await donorPage(params, cursor, 2)
    subjects.push(...page.subjects)
    cursor = page.next
  } while (cursor)
  return subjects
})

beforeAll(async () => {
  setClock(NOV_29)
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
  building = newId('gfd')
  await env.DB.prepare("INSERT INTO fundraising_funds (id, name, purpose, restricted, offered, state, is_default, sort, created_at, updated_at) VALUES (?, 'Building', 'The building', 1, 0, 'active', 0, 1, ?, ?)").bind(building, NOV_29, NOV_29).run()
  for (const id of ['acc_ada', 'acc_bea', 'acc_old', 'acc_new']) await account(id)
  await rows('UPDATE core_accounts SET merged_into_id = ? WHERE id = ?', 'acc_new', 'acc_old')
  await gift({ account: 'acc_ada', on: '2026-11-20', campaign: 'gcp_roof' })
  await gift({ account: 'acc_ada', fundId: building, on: '2024-01-10' })
  await gift({ account: 'acc_bea', state: 'refunded', on: '2026-06-01' })
  await gift({ account: 'acc_old', on: '2026-10-01' })
  await gift({ account: 'acc_new', on: '2026-10-02' })
  await gift({ account: 'acc_old', on: '2026-10-01', campaign: 'gcp_gala' })
  await gift({ email: 'Cy@Example.org', on: '2025-03-01', fundId: building })
  await gift({ email: 'cy@example.org', on: '2026-02-01' })
  await gift({ email: 'dee@example.org', state: 'abandoned' })
  await gift({ email: 'eve@example.org', state: 'pending' })
  await gift({ email: null, on: '2019-01-01' })
})

describe('fundraising.donors: past donors for an appeal', () => {
  it('is an audience source anyone who may see donations can use, never a reason for a notice', () => {
    expect(source).toMatchObject({ label: 'fundraising.audience.donors', side: 'audience', notices: false, ability: 'fundraising.donation.view' })
    expect(Object.entries(source.parameters).map(([key, p]) => [key, p.kind, p.optional])).toEqual([['fund', 'record', true], ['campaign', 'record', true], ['months', 'number', true]])
  })

  it('is offered to Communications as fundraising.donors once Communications is on', async () => {
    await setModule('communications', true)
    const found = await inContext(() => usePoint<{ label: string }>('communications.audience-source'))
    expect(found.find(c => c.id === 'fundraising.donors')?.value.label).toBe('fundraising.audience.donors')
  })

  it('gives one subject per donor who gave, a merged account as its survivor and an address in lower case', async () => {
    expect(await all({})).toEqual([{ accountId: 'acc_ada' }, { accountId: 'acc_bea' }, { accountId: 'acc_new' }, { email: 'cy@example.org' }])
    expect(await inContext(() => source.count({}))).toBe(4)
  })

  it('filters by fund, by campaign and by months back from today', async () => {
    expect(await all({ fund: building })).toEqual([{ accountId: 'acc_ada' }, { email: 'cy@example.org' }])
    expect(await all({ campaign: 'gcp_roof' })).toEqual([{ accountId: 'acc_ada' }])
    expect(await all({ months: 6 })).toEqual([{ accountId: 'acc_ada' }, { accountId: 'acc_bea' }, { accountId: 'acc_new' }])
    expect(await all({ fund: building, months: 24 })).toEqual([{ email: 'cy@example.org' }])
    expect(await inContext(() => source.count({ months: 1 }))).toBe(1)
  })

  it('answers whether one account is among them, a merged account\'s gifts counting for its survivor (COM-29)', async () => {
    const includes = (params: Record<string, unknown>, accountId: string) => inContext(() => source.includes(params, accountId))
    expect(await includes({}, 'acc_ada')).toBe(true)
    expect(await includes({}, 'acc_bea')).toBe(true)
    expect(await includes({ campaign: 'gcp_gala' }, 'acc_new')).toBe(true)
    expect(await includes({ campaign: 'gcp_gala' }, 'acc_ada')).toBe(false)
    expect(await includes({ fund: building, months: 24 }, 'acc_ada')).toBe(false)
    expect(await includes({ fund: building }, 'acc_ada')).toBe(true)
    expect(await includes({}, 'acc_nobody')).toBe(false)
    await expect(includes({ months: 0 }, 'acc_ada')).rejects.toThrow()
  })

  it('refuses parameters it does not understand', async () => {
    await expect(inContext(() => source.count({ months: 0 }))).rejects.toThrow()
    await expect(inContext(() => source.count({ fund: 7 }))).rejects.toThrow()
    await expect(inContext(() => source.count({ months: 121 }))).rejects.toThrow()
  })
})
