// CO-15 and CO-17 (part 8, completes-after-last-date): a form's hire enquiry becomes an enquiry hire
// engagement with its company and contact, once; and the daily task completes an engagement only
// once its performances and calls have all ended, with a draft settlement, or settles a deal of none.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready } from '../../../box-office/tests/integration/stage'
import hireEnquiry from '../../server/contributions/forms.outcome-action/hire-enquiry'
import completeEngagements from '../../server/tasks/complete-engagements'
import { eraseAccount } from '../../../core/server/identity/erasure'

const HOUR = 3_600_000

const inUnit = <T>(fn: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => Promise<T>) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit.view())
  await unit.commit()
  return out
}, { kind: 'job' } as never)

const answer = (text: string) => ({ value: text, text })
const enquiry = (responseId: string, input: Record<string, string>) => inUnit(unit => hireEnquiry.run(unit, {
  runId: newId('run'),
  input: Object.fromEntries(Object.entries(input).map(([k, v]) => [k, answer(v)])),
  response: { id: responseId, reference: 'HIRE-1' },
  actorId: null,
  at: NOV_16,
}))

beforeAll(async () => {
  setClock(NOV_16)
  await ready()
  for (const id of ['finance', 'companies']) await setModule(id, true)
  await inUnit(unit => changeSetting(unit, 'core.site.origin', 'https://theatre.example', { reason: 'test', confirm: true }))
})
afterAll(() => setClock(NOV_16))

describe('a hire enquiry from a form (CO-15, E1)', () => {
  it('makes the company, its contact and an enquiry, once', async () => {
    const responseId = newId('frr')
    const made = await enquiry(responseId, { name: 'Jo Bloggs', email: 'jo@choir.example', organisation: 'Riverside Choir', what: 'Spring concert' })
    expect(made).toEqual({ record: ['companies.engagement', expect.any(String)] })
    const engagementId = (made as { record: [string, string] }).record[1]
    const [engagement] = await rows<{ kind: string, state: string, title: string, company_id: string }>('SELECT kind, state, title, company_id FROM companies_engagements WHERE id = ?', engagementId)
    expect(engagement).toMatchObject({ kind: 'hire', state: 'enquiry', title: 'Spring concert' })
    expect(await rows('SELECT name, individual FROM companies_companies WHERE id = ?', engagement!.company_id)).toEqual([{ name: 'Riverside Choir', individual: 0 }])
    expect(await rows('SELECT is_primary FROM companies_contacts WHERE company_id = ?', engagement!.company_id)).toEqual([{ is_primary: 1 }])

    expect(await enquiry(responseId, { name: 'Jo Bloggs', email: 'jo@choir.example', organisation: 'Riverside Choir' })).toEqual(made)
    const again = await enquiry(newId('frr'), { name: 'Jo Bloggs', email: 'jo@choir.example', organisation: 'riverside choir' })
    expect((await rows<{ company_id: string }>('SELECT company_id FROM companies_engagements WHERE id = ?', (again as { record: [string, string] }).record[1]))[0]!.company_id).toBe(engagement!.company_id)
  })

  it('makes a private hirer when there is no organisation, and skips a response with no address', async () => {
    const made = await enquiry(newId('frr'), { name: 'Sam Party', email: 'sam@party.example' }) as { record: [string, string] }
    const [company] = await rows<{ name: string, individual: number, data_class: string }>('SELECT c.name, c.individual, c.data_class FROM companies_companies c JOIN companies_engagements e ON e.company_id = c.id WHERE e.id = ?', made.record[1])
    expect(company).toEqual({ name: 'Sam Party', individual: 1, data_class: 'personal' })
    expect(await enquiry(newId('frr'), { name: 'Nobody' })).toEqual({ skipped: expect.stringContaining('no email address') })
  })

  it('anonymises a private hirer\'s company when the person is erased, keeping the engagement (CO-11, G7)', async () => {
    const made = await enquiry(newId('frr'), { name: 'Erin Erased', email: 'erin@party.example' }) as { record: [string, string] }
    const [{ company_id: companyId }] = await rows<{ company_id: string }>('SELECT company_id FROM companies_engagements WHERE id = ?', made.record[1]) as [{ company_id: string }]
    await rows('UPDATE companies_companies SET public_name = \'Erin\'\'s party\', address = \'1 High Street\', postcode = \'NG1 1AA\', invoice_email = \'erin@party.example\' WHERE id = ?', companyId)
    const [{ accountId }] = await rows<{ accountId: string }>('SELECT individual_account_id AS accountId FROM companies_companies WHERE id = ?', companyId) as [{ accountId: string }]
    await inContext(() => eraseAccount(accountId))
    const [company] = await rows<Record<string, unknown>>('SELECT name, name_key, public_name, address, postcode, invoice_email, individual FROM companies_companies WHERE id = ?', companyId)
    expect(company).toEqual({ name: `Private hirer ${companyId.slice(-8)}`, name_key: '', public_name: null, address: null, postcode: null, invoice_email: null, individual: 1 })
    expect(await rows('SELECT kind, state FROM companies_engagements WHERE id = ?', made.record[1])).toEqual([{ kind: 'hire', state: 'enquiry' }])
  })
})

describe('completing after the last date (CO-17, E4)', () => {
  async function confirmed(deal: string | null) {
    setClock(NOV_16)
    const h = await house(10, { open: false })
    const companyId = newId('cpy')
    const engagementId = newId('cpe')
    await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)', companyId, `Company ${companyId}`)
    await rows('INSERT INTO companies_engagements (id, company_id, kind, production_id, title, state, currency, created_at, updated_at) VALUES (?, ?, \'visiting\', ?, \'Done\', \'confirmed\', \'GBP\', 0, 0)', engagementId, companyId, h.productionId)
    if (deal) {
      await rows(`INSERT INTO companies_agreements (id, engagement_id, version, deal_type, guarantee_minor, guest_names_due, settle_within, state, created_at)
        VALUES (?, ?, 1, ?, ?, '1d', '14d', 'accepted', 0)`, newId('cpa'), engagementId, deal, deal === 'guarantee' ? 10_000 : null)
    }
    const [production] = await rows<{ last_ends_at: number }>('SELECT last_ends_at FROM core_productions WHERE id = ?', h.productionId)
    return { engagementId, lastEndsAt: production!.last_ends_at }
  }
  const run = () => inUnit(unit => completeEngagements(unit as never, { dueAt: Date.now() } as never) as Promise<void>)
  const state = async (id: string) => (await rows<{ state: string }>('SELECT state FROM companies_engagements WHERE id = ?', id))[0]!.state

  it('waits for the last performance and call, then completes with a draft settlement', async () => {
    const e = await confirmed('guarantee')
    await rows('INSERT INTO companies_calls (id, engagement_id, kind, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, \'get-out\', ?, ?, 0, 0)', newId('cpca'), e.engagementId, e.lastEndsAt, e.lastEndsAt + 2 * HOUR)
    setClock(e.lastEndsAt + HOUR)
    await run()
    expect(await state(e.engagementId)).toBe('confirmed')
    setClock(e.lastEndsAt + 3 * HOUR)
    await run()
    await run()
    expect(await state(e.engagementId)).toBe('completed')
    expect(await rows('SELECT state, balance_minor, prepared_by FROM companies_settlements WHERE engagement_id = ?', e.engagementId)).toEqual([{ state: 'draft', balance_minor: 10_000, prepared_by: null }])
  })

  it('leaves an engagement confirmed while its production has only drafts, as an accepted call entry\'s has before the plan is published', async () => {
    setClock(NOV_16)
    const h = await house(10, { open: false })
    const productionId = newId('prd')
    await rows('INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, ?, \'Not Yet\', \'visiting\', \'draft\', 1, 1, 0, 0, 0)', productionId, productionId)
    const [space] = await rows<{ venue_id: string, space_id: string }>('SELECT venue_id, space_id FROM core_performances WHERE id = ?', h.performanceId)
    await rows('INSERT INTO core_performances (id, production_id, venue_id, space_id, starts_at, ends_at, operating_day, state, created_at) VALUES (?, ?, ?, ?, ?, ?, \'2026-12-20\', \'draft\', 0)',
      newId('perf'), productionId, space!.venue_id, space!.space_id, Date.UTC(2026, 11, 20, 19), Date.UTC(2026, 11, 20, 21))
    const companyId = newId('cpy')
    const engagementId = newId('cpe')
    await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)', companyId, `Company ${companyId}`)
    await rows('INSERT INTO companies_engagements (id, company_id, kind, production_id, title, state, currency, created_at, updated_at) VALUES (?, ?, \'act\', ?, \'Not Yet\', \'confirmed\', \'GBP\', 0, 0)', engagementId, companyId, productionId)
    setClock(NOV_16 + 2 * 86_400_000)
    await run()
    expect(await state(engagementId)).toBe('confirmed')
  })

  it('completes a hire with no production once its calls have ended, with a draft settlement of its fee, and still completes the rest', async () => {
    setClock(NOV_16)
    const companyId = newId('cpy')
    const hire = newId('cpe')
    await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)', companyId, `Hirer ${companyId}`)
    await rows('INSERT INTO companies_engagements (id, company_id, kind, title, state, currency, created_at, updated_at) VALUES (?, ?, \'hire\', \'Party\', \'confirmed\', \'GBP\', 0, 0)', hire, companyId)
    await rows(`INSERT INTO companies_agreements (id, engagement_id, version, deal_type, hire_fee_minor, hire_fee_basis, guest_names_due, settle_within, state, created_at)
      VALUES (?, ?, 1, 'hire', 25000, 'flat', '1d', '14d', 'accepted', 0)`, newId('cpa'), hire)
    await rows('INSERT INTO companies_calls (id, engagement_id, kind, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, \'get-in\', ?, ?, 0, 0)', newId('cpca'), hire, NOV_16 + HOUR, NOV_16 + 3 * HOUR)
    const other = await confirmed('none')
    setClock(Math.max(other.lastEndsAt, NOV_16 + 3 * HOUR) + HOUR)
    await run()
    expect([await state(hire), await state(other.engagementId)]).toEqual(['completed', 'settled'])
    expect(await rows('SELECT s.state, s.balance_minor FROM companies_settlements s WHERE s.engagement_id = ?', hire)).toEqual([{ state: 'draft', balance_minor: -25000 }])
    expect(await rows('SELECT action FROM core_audit WHERE record_type = \'companies.engagement\' AND record_id = ?', hire)).toEqual([{ action: 'state' }])
  })

  it('completes the others when one engagement cannot settle, each in a unit of its own', async () => {
    const good = await confirmed('guarantee')
    const companyId = (await rows<{ company_id: string }>('SELECT company_id FROM companies_engagements WHERE id = ?', good.engagementId))[0]!.company_id
    const stuck = newId('cpe')
    await rows('INSERT INTO companies_engagements (id, company_id, kind, production_id, title, state, currency, created_at, updated_at) VALUES (?, ?, \'visiting\', NULL, \'Stuck\', \'confirmed\', \'GBP\', 0, 0)', stuck, companyId)
    await rows(`INSERT INTO companies_agreements (id, engagement_id, version, deal_type, guarantee_minor, guest_names_due, settle_within, state, created_at)
      VALUES (?, ?, 1, 'guarantee', 5000, '1d', '14d', 'accepted', 0)`, newId('cpa'), stuck)
    await rows('INSERT INTO companies_calls (id, engagement_id, kind, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, \'get-out\', ?, ?, 0, 0)', newId('cpca'), stuck, good.lastEndsAt - 2 * HOUR, good.lastEndsAt - HOUR)
    setClock(good.lastEndsAt + HOUR)
    await run()
    expect(await state(good.engagementId)).toBe('completed')
    expect(await state(stuck)).toBe('confirmed')
  })

  it('settles a deal of none, and one with no accepted agreement, straight away with no settlement', async () => {
    const none = await confirmed('none')
    const bare = await confirmed(null)
    setClock(Math.max(none.lastEndsAt, bare.lastEndsAt) + HOUR)
    await run()
    expect(await state(none.engagementId)).toBe('settled')
    expect(await state(bare.engagementId)).toBe('settled')
    expect(await rows('SELECT id FROM companies_settlements WHERE engagement_id IN (?, ?)', none.engagementId, bare.engagementId)).toEqual([])
  })
})
