// The money modules' palette searches (core.search-source): each finds its own records by the fields
// its spec names, case aside, and answers nothing for an empty query.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { inContext, rows, setModule } from './helpers'
import defaultFund from '../../layers/fundraising/server/listeners/default-fund'
import { searchCampaigns, searchDonations, searchGrants, searchSponsorships } from '../../layers/fundraising/server/search'
import { searchBudgets, searchClaims } from '../../layers/budgets/server/search'
import { searchBills, searchInvoices } from '../../layers/invoicing/server/search'

const NOV_30 = Date.UTC(2026, 10, 30, 12) // not-policy: a test's moment
const ids: Record<string, string> = {}

async function insert(table: string, values: Record<string, unknown>): Promise<string> {
  const id = values.id as string
  const keys = Object.keys(values)
  await env.DB.prepare(`INSERT INTO ${table} (${keys.join(', ')}, created_at, updated_at) VALUES (${keys.map(() => '?').join(', ')}, ?, ?)`)
    .bind(...Object.values(values), NOV_30, NOV_30).run()
  return id
}

beforeAll(async () => {
  setClock(NOV_30)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { confirm: true })
    await unit.commit()
  })
  for (const id of ['finance', 'payments', 'fundraising', 'budgets', 'invoicing']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit.view())
    await unit.commit()
  })
  const fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  await rows("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES ('acc_tre', 'Treasurer', 'self', ?, ?)", NOV_30, NOV_30)
  ids.gift = await insert('fundraising_donations', { id: newId('gdn'), reference: 'G-7001', donor_name: 'Ada Lovelace', amount_minor: 1000, currency: 'GBP', fund_id: fund, channel: 'online', state: 'received', received_on: '2026-11-30' })
  ids.campaign = await insert('fundraising_campaigns', { id: newId('gcp'), slug: 'mend-the-roof', title: 'Mend the Roof', summary: 'S', fund_id: fund, currency: 'GBP', opens_at: NOV_30, show_total: 1, count_gift_aid: 0, created_by: 'acc_tre' })
  ids.sponsorship = await insert('fundraising_sponsorships', { id: newId('gsp'), sponsor_name: 'Brewery Ltd', covers: 'theatre', amount_minor: 50000, currency: 'GBP', starts_on: '2026-09-01', ends_on: '2027-08-31', looked_after_by: 'acc_tre' })
  ids.grant = await insert('fundraising_grant_applications', { id: newId('gga'), title: 'Outreach tour', funder_name: 'Arts Council', fund_id: fund, lead_id: 'acc_tre', currency: 'GBP' })
  ids.budget = await insert('budgets_budgets', { id: newId('bdg'), name: 'Technical department', scope: 'general', year_starts_on: '2026-08-01', currency: 'GBP', proposed_by: 'acc_tre' })
  ids.claim = await insert('budgets_claims', { id: newId('bcl'), number: 'C-0042', claimant_id: 'acc_tre', title: 'Gaffer tape', currency: 'GBP', pay_route: 'bank-transfer', state: 'submitted' })
  ids.draftClaim = await insert('budgets_claims', { id: newId('bcl'), claimant_id: 'acc_tre', title: 'Gaffer draft', currency: 'GBP', pay_route: 'bank-transfer' })
  const series = await insert('invoicing_series', { id: newId('isr'), name: 'Test series', kind: 'invoice', prefix: 'T' })
  ids.invoice = await insert('invoicing_invoices', { id: newId('inv'), direction: 'out', kind: 'invoice', series_id: series, number: 'INV-0007', bill_to_name: 'Drama Society', reference: 'PO 77', currency: 'GBP', created_by: 'acc_tre' })
  ids.bill = await insert('invoicing_invoices', { id: newId('inv'), direction: 'in', kind: 'invoice', number: 'B-0003', bill_to_name: 'Lamp Hire Co', reference: 'PO 77', currency: 'GBP', created_by: 'acc_tre' })
})

describe('the money modules\' palette searches', () => {
  it('find gifts by reference or donor, and campaigns, sponsorships and grants by name', async () => {
    expect(await inContext(() => searchDonations('g-7001'))).toEqual([ids.gift])
    expect(await inContext(() => searchDonations('lovelace'))).toEqual([ids.gift])
    expect(await inContext(() => searchCampaigns('roof'))).toEqual([ids.campaign])
    expect(await inContext(() => searchSponsorships('brewery'))).toEqual([ids.sponsorship])
    expect(await inContext(() => searchGrants('arts council'))).toEqual([ids.grant])
    expect(await inContext(() => searchGrants('outreach'))).toEqual([ids.grant])
  })

  it('find claims by number or title, never a draft, and budgets by name', async () => {
    expect(await inContext(() => searchClaims('c-0042'))).toEqual([ids.claim])
    expect(await inContext(() => searchClaims('gaffer'))).toEqual([ids.claim])
    expect(await inContext(() => searchBudgets('technical'))).toEqual([ids.budget])
  })

  it('keep invoices and bills apart, by number, party or reference', async () => {
    expect(await inContext(() => searchInvoices('po 77'))).toEqual([ids.invoice])
    expect(await inContext(() => searchBills('po 77'))).toEqual([ids.bill])
    expect(await inContext(() => searchInvoices('drama'))).toEqual([ids.invoice])
    expect(await inContext(() => searchBills('lamp'))).toEqual([ids.bill])
    expect(await inContext(() => searchInvoices('lamp'))).toEqual([])
  })
})
