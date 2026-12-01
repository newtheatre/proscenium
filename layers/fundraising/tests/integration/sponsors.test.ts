// Sponsors thanked in public (FR-33, rule S4): an active, acknowledged sponsorship appears on the
// supporters page with its described logo and link, and on the page of the production it covers;
// one naming a company from Companies is listed on that company's page.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, keptOff, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { sectionsFor } from '../../../public-site/server/shape'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import terms from '../../server/tasks/sponsorship-terms'
import listPost from '../../server/api/fundraising/sponsorships/index.post'
import optionsGet from '../../server/api/fundraising/sponsorships/options.get'
import oneGet from '../../server/api/fundraising/sponsorships/[id]/index.get'
import onePatch from '../../server/api/fundraising/sponsorships/[id]/index.patch'
import logoPost from '../../server/api/fundraising/sponsorships/[id]/logo.post'
import logoDelete from '../../server/api/fundraising/sponsorships/[id]/logo.delete'
import companyGet from '../../server/api/fundraising/companies/[id]/sponsorships.get'
import sponsorsGet from '../../server/api/fundraising/productions/[id]/sponsors.get'
import supportGet from '../../server/api/fundraising/support/index.get'

const DEC_1 = Date.UTC(2026, 11, 1, 12) // not-policy: a test's moment
const handle = server({
  'POST /api/fundraising/sponsorships': listPost,
  'GET /api/fundraising/sponsorships/options': optionsGet,
  'GET /api/fundraising/sponsorships/:id': oneGet,
  'PATCH /api/fundraising/sponsorships/:id': onePatch,
  'POST /api/fundraising/sponsorships/:id/logo': logoPost,
  'DELETE /api/fundraising/sponsorships/:id/logo': logoDelete,
  'GET /api/fundraising/companies/:id/sponsorships': companyGet,
  'GET /api/fundraising/productions/:id/sponsors': sponsorsGet,
  'GET /api/fundraising/support': supportGet,
})
const officer = person(['fundraising.sponsorship.manage'])

async function req<T = any>(method: string, path: string, body?: unknown, actor: typeof officer | null = officer): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor: actor ?? undefined, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const image = (id: string, ownerId: string, alt: string | null) => env.DB.prepare(
  `INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, text_class, media_type, byte_size, sha256, access, state, alt_text, created_at)
    VALUES (?, ?, 'fundraising.sponsorship', ?, 'fundraising.sponsor-logo', 'public', 'image/png', 10, 'x', 'public', 'ready', ?, ?)`,
).bind(id, `k-${id}`, ownerId, alt, DEC_1).run()

let production = ''
let company = ''
const fields = (over: Record<string, unknown> = {}) => ({
  sponsorName: 'Acme Printing', contactName: null, contactEmail: null, levelTermId: null, covers: 'production', seasonId: null, productionId: production,
  amountMinor: 50000, inKind: null, startsOn: '2026-12-01', endsOn: '2027-03-31', acknowledge: true, link: 'https://acme.example', lookedAfterBy: null, note: null, ...over,
})
async function active(over: Record<string, unknown> = {}): Promise<string> {
  const made = await req('POST', '/api/fundraising/sponsorships', fields(over))
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  expect((await req('PATCH', `/api/fundraising/sponsorships/${made.body.sponsorshipId}`, { step: 'agree' })).status).toBe(200)
  await commit(unit => terms(unit))
  return made.body.sponsorshipId
}

beforeAll(async () => {
  setClock(DEC_1)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising', 'companies', 'public-site']) await setModule(id, true)
  // Enabling a module seeds its vocabularies (core's seed-vocabularies listener), which setModule skips.
  await inContext(() => ensureVocabularies())
  production = newId('prd')
  await env.DB.prepare("INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, 'hamlet', 'Hamlet', 'own', 'published', 1, 1, 0, 0, ?)").bind(production, DEC_1).run()
  company = newId('com')
  await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)', company, 'Acme Printing Ltd')
})

describe('FR-33: a sponsor named as a company', () => {
  it.skipIf(keptOff('companies'))('offers the companies, refuses one that is not there, and lists the sponsorship on the company', async () => {
    expect((await req('GET', '/api/fundraising/sponsorships/options')).body.companies).toEqual([{ id: company, title: 'Acme Printing Ltd' }])
    expect((await req('POST', '/api/fundraising/sponsorships', fields({ companyId: 'com_missing' }))).body.code).toBe('core.not-found')
    const id = await active({ companyId: company })
    expect((await req('GET', `/api/fundraising/sponsorships/${id}`)).body.sponsorship).toMatchObject({ companyId: company, companyName: 'Acme Printing Ltd' })
    expect((await req('GET', `/api/fundraising/companies/${company}/sponsorships`)).body.sponsorships).toMatchObject([{ id, state: 'active' }])
    expect((await req('GET', `/api/fundraising/companies/${company}/sponsorships`, undefined, person([]))).status).toBe(403)
  })
})

describe('S4: sponsors thanked in public', () => {
  let id = ''
  it('puts a described logo to use, audited, and refuses one with no description', async () => {
    id = await active({ sponsorName: 'Bright Lights', amountMinor: 90000 })
    await image('fil_bare', id, null)
    expect((await req('POST', `/api/fundraising/sponsorships/${id}/logo`, { fileId: 'fil_bare' })).body.code).toBe('core.files.alt-text-required')
    await image('fil_logo', id, 'Bright Lights logo')
    expect((await req('POST', `/api/fundraising/sponsorships/${id}/logo`, { fileId: 'fil_logo' })).status).toBe(200)
    expect((await req('GET', `/api/fundraising/sponsorships/${id}`)).body.logo).toEqual({ url: '/files/fil_logo', alt: 'Bright Lights logo' })
    expect(await rows("SELECT 1 FROM core_audit WHERE record_type = 'fundraising.sponsorship' AND record_id = ? AND action = 'update'", id)).toHaveLength(1)
  })

  it.skipIf(keptOff('companies'))('shows active acknowledged sponsors, largest first, on the supporters page and the production they cover', async () => {
    const quiet = await active({ sponsorName: 'Quiet Ltd', acknowledge: false })
    await req('POST', '/api/fundraising/sponsorships', fields({ sponsorName: 'Not Yet Agreed' }))
    const elsewhere = await active({ sponsorName: 'Whole House', covers: 'theatre', productionId: null, amountMinor: 10000, link: null })
    const support = (await req('GET', '/api/fundraising/support', undefined, null)).body.sponsors
    expect(support.map((s: { name: string }) => s.name)).toEqual(['Bright Lights', 'Acme Printing', 'Whole House'])
    expect(support[0]).toEqual({ id, name: 'Bright Lights', link: 'https://acme.example', logoUrl: '/files/fil_logo', logoAlt: 'Bright Lights logo' })
    expect(support.find((s: { id: string }) => s.id === quiet)).toBeUndefined()
    const onShow = (await req('GET', `/api/fundraising/productions/${production}/sponsors`, undefined, null)).body.sponsors
    expect(onShow.map((s: { name: string }) => s.name)).toEqual(['Bright Lights', 'Acme Printing'])
    expect(onShow.find((s: { id: string }) => s.id === elsewhere)).toBeUndefined()
    expect(await inContext(() => sectionsFor('public-site.production-section', production))).toEqual([{ id: 'fundraising.sponsors', component: 'FundraisingProductionSponsors' }])
    expect(await inContext(() => sectionsFor('public-site.production-section', newId('prd')))).toEqual([])
  })

  it('takes the logo off, so the name shows alone, and keeps the file restorable', async () => {
    expect((await req('DELETE', `/api/fundraising/sponsorships/${id}/logo`, {})).status).toBe(200)
    expect((await req('DELETE', `/api/fundraising/sponsorships/${id}/logo`, {})).body.code).toBe('fundraising.sponsorship.no-logo')
    const support = (await req('GET', '/api/fundraising/support', undefined, null)).body.sponsors
    expect(support[0]).toMatchObject({ name: 'Bright Lights', logoUrl: null, logoAlt: null })
    expect((await rows<{ state: string }>("SELECT state FROM core_files WHERE id = 'fil_logo'"))[0]!.state).toBe('deleted')
  })
})
