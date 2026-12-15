// E3: merging two companies repoints Fundraising's gifts, sponsorships and grant funders to the company
// kept, names untouched; undoing it moves back exactly what moved, and nothing added since.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import listener from '../../server/listeners/company-merged'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const KEPT = 'cmp_kept'
const DUPLICATE = 'cmp_duplicate'
const OTHER = 'cmp_other'

async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const merged = (mergeId: string, undone: boolean) =>
  commit(unit => listener({ name: 'companies.company.merged', payload: { mergeId, survivorId: KEPT, mergedId: DUPLICATE, undone } } as never, unit))

let fund = ''
let reference = 9000 // not-policy: a test's first gift reference

async function gift(companyId: string): Promise<string> {
  const id = newId('gdn')
  reference += 1
  await env.DB.prepare(`INSERT INTO fundraising_donations (id, reference, company_id, organisation_name, amount_minor, currency, fund_id, channel, state, received_on, gift_aid, created_at, updated_at)
    VALUES (?, ?, ?, 'Duplicate Ltd', 5000, 'GBP', ?, 'online', 'received', '2026-11-20', 'none', ?, ?)`).bind(id, `G-${reference}`, companyId, fund, NOV_29, NOV_29).run()
  return id
}
async function sponsorship(companyId: string): Promise<string> {
  const id = newId('gsp')
  await env.DB.prepare(`INSERT INTO fundraising_sponsorships (id, company_id, sponsor_name, covers, amount_minor, currency, starts_on, ends_on, created_at, updated_at)
    VALUES (?, ?, 'Duplicate Ltd', 'theatre', 50000, 'GBP', '2026-09-01', '2027-08-31', ?, ?)`).bind(id, companyId, NOV_29, NOV_29).run()
  return id
}
async function grant(companyId: string): Promise<string> {
  const id = newId('gga')
  await env.DB.prepare(`INSERT INTO fundraising_grant_applications (id, title, funder_company_id, funder_name, fund_id, lead_id, currency, created_at, updated_at)
    VALUES (?, 'Roof grant', ?, 'Duplicate Trust', ?, 'acc_lead', 'GBP', ?, ?)`).bind(id, companyId, fund, NOV_29, NOV_29).run()
  return id
}
const HOLDERS = {
  gift: ['fundraising_donations', 'company_id', 'organisation_name'],
  sponsorship: ['fundraising_sponsorships', 'company_id', 'sponsor_name'],
  grant: ['fundraising_grant_applications', 'funder_company_id', 'funder_name'],
} as const
async function companyOf(kind: keyof typeof HOLDERS, id: string) {
  const [table, column, name] = HOLDERS[kind]
  return (await rows<{ company: string, name: string }>(`SELECT ${column} AS company, ${name} AS name FROM ${table} WHERE id = ?`, id))[0]!
}

beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES ('acc_lead', 'Ola Lead', 'invite', ?, ?)").bind(NOV_29, NOV_29).run()
})

describe('E3: a company merge in Fundraising', () => {
  it('repoints gifts, sponsorships and grant funders to the company kept, and keeps their names', async () => {
    const [g, s, a, other] = [await gift(DUPLICATE), await sponsorship(DUPLICATE), await grant(DUPLICATE), await gift(OTHER)]
    await merged('cpm_one', false)
    expect(await companyOf('gift', g)).toEqual({ company: KEPT, name: 'Duplicate Ltd' })
    expect(await companyOf('sponsorship', s)).toEqual({ company: KEPT, name: 'Duplicate Ltd' })
    expect(await companyOf('grant', a)).toEqual({ company: KEPT, name: 'Duplicate Trust' })
    expect((await companyOf('gift', other)).company).toBe(OTHER)
    expect(await rows("SELECT 1 FROM core_audit WHERE record_id = ? AND detail LIKE '%cpm_one%'", KEPT)).toHaveLength(1)
  })

  it('moves back on undo exactly what the merge moved, and leaves what was added to the company kept since', async () => {
    const [moved, kept] = [await gift(DUPLICATE), await gift(KEPT)]
    await merged('cpm_two', false)
    await merged('cpm_two', false)
    const since = await gift(KEPT)
    await merged('cpm_two', true)
    expect((await companyOf('gift', moved)).company).toBe(DUPLICATE)
    expect((await companyOf('gift', kept)).company).toBe(KEPT)
    expect((await companyOf('gift', since)).company).toBe(KEPT)
    expect(await rows("SELECT 1 FROM fundraising_company_moves WHERE merge_id = 'cpm_two'")).toHaveLength(0)
  })
})
