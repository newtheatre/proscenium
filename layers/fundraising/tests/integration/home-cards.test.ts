// The console home's Fundraising cards: a collection waiting for a second counter shows to everyone who
// may count but the person who counted it; a claim in progress to those who prepare claims; a report owed
// to a funder, overdue or due within the notice, to those who manage grants. Each count is nought once done.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import toCheck from '../../server/contributions/core.count/collections-to-check'
import claimsOpen from '../../server/contributions/core.count/claims-open'
import reportsDue from '../../server/contributions/core.count/grant-reports-due'
import collectionPost from '../../server/api/fundraising/collections/index.post'
import checkPost from '../../server/api/fundraising/collections/[id]/check.post'
import grantPost from '../../server/api/fundraising/grants/index.post'
import grantPatch from '../../server/api/fundraising/grants/[id]/index.patch'
import reportPost from '../../server/api/fundraising/grants/[id]/reports/index.post'

const DEC_5 = Date.UTC(2026, 11, 5, 12) // not-policy: a test's moment
const handle = server({
  'POST /api/fundraising/collections': collectionPost,
  'POST /api/fundraising/collections/:id/check': checkPost,
  'POST /api/fundraising/grants': grantPost,
  'PATCH /api/fundraising/grants/:id': grantPatch,
  'POST /api/fundraising/grants/:id/reports': reportPost,
})
const counter = person(['fundraising.collection.record'])
const second = person(['fundraising.collection.record'])
const treasurer = person(['fundraising.claim.prepare'])
const lead = person(['fundraising.grant.manage'])
const onlooker = person(['fundraising.donation.view'])

async function req<T = any>(method: string, path: string, body: unknown, actor = counter): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const count = (card: { value: (actor: typeof counter) => Promise<number> }, actor: typeof counter) => inContext(() => card.value(actor), actor)

let fund = ''
beforeAll(async () => {
  setClock(DEC_5)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await env.DB.prepare('SELECT id FROM fundraising_funds WHERE is_default = 1').first<{ id: string }>())!.id
  await commit(unit => changeSetting(unit, 'fundraising.collections.enabled', true))
})

describe('the console home cards', () => {
  it('asks a second counter, not the first, to check a collection, and stops once it is checked', async () => {
    const made = await req('POST', '/api/fundraising/collections', { beneficiaryName: 'Nightline', collectedOn: '2026-12-04', performanceId: null, totalMinor: 4210 })
    expect(made.status).toBe(200)
    expect(await count(toCheck, counter)).toBe(0)
    expect(await count(toCheck, second)).toBe(1)
    expect(await count(toCheck, onlooker)).toBe(0)
    expect((await req('POST', `/api/fundraising/collections/${made.body.collectionId}/check`, { countedMinor: 4210 }, second)).status).toBe(200)
    expect(await count(toCheck, second)).toBe(0)
  })

  it('shows a claim in progress to those who prepare claims, and not once it is paid or cancelled', async () => {
    expect(await count(claimsOpen, treasurer)).toBe(0)
    // A paid claim carries its submission and payment, as the table's checks require.
    const insert = (state: string, n: number) => env.DB.prepare("INSERT INTO fundraising_claims (id, number, state, up_to, rate_percent, currency, hmrc_reference, submitted_on, paid_on, paid_minor, created_by, created_at, updated_at) VALUES (?, ?, ?, '2026-12-01', 25, 'GBP', ?, ?, ?, ?, ?, ?, ?)")
      .bind(newId('gcl'), n, state, ...(state === 'paid' ? ['HMRC-1', '2026-11-01', '2026-11-20', 2500] : [null, null, null, null]), treasurer.accountId, DEC_5, DEC_5).run()
    await insert('paid', 1)
    await insert('cancelled', 2)
    expect(await count(claimsOpen, treasurer)).toBe(0)
    await insert('draft', 3)
    expect(await count(claimsOpen, treasurer)).toBe(1)
    expect(await count(claimsOpen, onlooker)).toBe(0)
  })

  it('counts reports owed to funders that are overdue or due within the notice, for grant managers', async () => {
    const leadId = newId('acc')
    await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, 'Ola Writer', 'invite', ?, ?)").bind(leadId, DEC_5, DEC_5).run()
    const made = await req('POST', '/api/fundraising/grants', { title: 'Captions', funderName: 'Arts Trust', contactName: null, contactEmail: null, fundId: fund, productionId: null, leadId, deadlineAt: null }, lead)
    const id = made.body.grantId as string
    for (const step of [{ step: 'draft' }, { step: 'submit', askedMinor: 100000, submittedOn: '2026-10-01' }, { step: 'award', awardedMinor: 80000, decidedOn: '2026-11-01', conditions: 'Credit the funder.' }])
      expect((await req('PATCH', `/api/fundraising/grants/${id}`, step, lead)).status).toBe(200)
    // The notice is fourteen days by default: one report inside it, one well beyond it.
    await req('POST', `/api/fundraising/grants/${id}/reports`, { kind: 'interim', dueOn: '2026-12-12' }, lead)
    await req('POST', `/api/fundraising/grants/${id}/reports`, { kind: 'final', dueOn: '2027-05-01' }, lead)
    expect(await count(reportsDue, lead)).toBe(1)
    expect(await count(reportsDue, onlooker)).toBe(0)
  })
})
