// My rehearsals in a real browser (screens M1 and M2; RH-31, RH-32): a cast member sees the call they
// are called to with their own time, marks it seen with Undo, and says they can't make another.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const stamp = Date.now() % 1_000_000
const grants = (abilities: string[]) => abilities.map(ability => ({ ability, via: 'test' }))
const manager = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), grants: grants(['core.modules.manage', 'core.settings.manage', 'core.production.create', 'productions.team.manage', 'productions.position.manage', 'rehearsals.schedule.manage', 'rehearsals.settings.manage']) }
const cast = { kind: 'person', accountId: `acc_cast${stamp}`, name: 'Cass Cast', assurance: 'strong', reassertedAt: Date.now(), grants: [] }
const output = fileURLToPath(new URL('../../.output', import.meta.url))
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const write = async (api: APIRequestContext, method: 'post' | 'put', path: string, data: object) => {
  const response = await api[method](path, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(response.ok(), await response.text()).toBe(true)
  return response.json()
}
// A day a fortnight ahead, at whole hours in London.
const day = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10)
const at = (offsetDays: number, hour: number) => Date.parse(`${day}T00:00:00Z`) + offsetDays * 86_400_000 + hour * 3_600_000

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
async function noViolations(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => null))))
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ playwright }) => {
  // The cast member holds a role that opens the members' area, written as the Admin screens would.
  const t0 = Date.now() - 60_000
  const sql = [
    `INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES ('${cast.accountId}', '${cast.name}', 'self', ${t0}, ${t0})`,
    `INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES ('rol_rh${stamp}', 'rh-${stamp}', 'Rehearsal tests', 0, 1, 0, 'none', ${t0})`,
    `INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES ('grt_rh${stamp}', '${cast.accountId}', 'rol_rh${stamp}', 'site', ${t0}, 'acc_e2eowner', ${t0})`,
  ].join('; ')
  execFileSync('bunx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--persist-to', '../.wrangler/e2e', '--config', 'server/wrangler.json', '--command', sql], { cwd: output, stdio: 'pipe' })
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  await write(api, 'put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  for (const id of ['productions', 'spaces', 'availability', 'rehearsals']) await write(api, 'put', `/api/core/modules/${id}`, { on: true })
  const production = await write(api, 'post', '/api/core/productions', { title: `Twelfth Night ${stamp}`, kind: 'own' })
  const { departments } = await (await api.get('/api/productions/positions')).json() as { departments: { id: string }[] }
  const position = await write(api, 'post', '/api/productions/positions', { name: `Ensemble ${stamp}`, departmentTermId: departments[0]!.id })
  await write(api, 'post', `/api/productions/${production.id}/team`, { accountId: cast.accountId, positionId: position.id })
  await write(api, 'put', `/api/rehearsals/productions/${production.id}/schedule`, { firstDate: day, lastDate: new Date(Date.parse(day) + 7 * 86_400_000).toISOString().slice(0, 10) })
  const { kinds } = await (await api.get('/api/rehearsals/kinds')).json() as { kinds: { id: string, slug: string }[] }
  const kindTermId = kinds.find(k => k.slug === 'rehearsal')!.id
  const body = (offset: number, title: string) => ({ productionId: production.id, kindTermId, title, startsAt: at(offset, 18), endsAt: at(offset, 21), bookableId: null, place: 'The studio', notes: 'Off book for Act 1.', privateNotes: null, people: [{ accountId: cast.accountId, fromAt: at(offset, 19), untilAt: null }] })
  for (const [offset, title] of [[0, 'Act 1 blocking'], [1, 'Act 2 blocking']] as const) {
    const { callId } = await write(api, 'post', '/api/rehearsals/calls', body(offset, title))
    await write(api, 'post', `/api/rehearsals/calls/${callId}/publish`, {})
  }
  await api.dispose()
})

test.describe('a cast member', () => {
  test.use(as(cast))
  test('sees their calls by day with their own time, and marks one seen', async ({ page }) => {
    await visit(page, '/account/rehearsals')
    const first = page.getByRole('listitem').filter({ hasText: `Act 1 blocking, Twelfth Night ${stamp}` })
    const clock = (ms: number) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' }).format(ms)
    await expect(first).toContainText(`${clock(at(0, 19))} to ${clock(at(0, 21))}`)
    await expect(first).toContainText('The studio')
    await noViolations(page)
    await first.getByRole('button', { name: 'Seen' }).click()
    await expect(page.getByText('Marked as seen', { exact: true })).toBeVisible()
    await expect(first.getByRole('button', { name: 'Seen' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(first.getByRole('button', { name: 'Seen' })).toBeVisible()
  })

  test('says they can\'t make a call, with a note, from the call\'s own page', async ({ page }) => {
    await visit(page, '/account/rehearsals')
    await page.getByRole('link', { name: new RegExp(`Act 2 blocking, Twelfth Night ${stamp}`) }).click()
    await expect(page.getByRole('heading', { name: `Act 2 blocking, Twelfth Night ${stamp}` })).toBeVisible()
    await expect(page.getByText('Off book for Act 1.')).toBeVisible()
    await page.getByRole('button', { name: 'Can\'t make it' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('textbox').fill('I have an exam that evening.')
    await noViolations(page)
    await dialog.getByRole('button', { name: 'Tell the stage manager' }).click()
    await expect(page.getByText('The stage manager has been told', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Can\'t make it' })).toHaveCount(0)
    await noViolations(page)
  })

  test('offers "Add to your calendar" until a calendar has fetched the address, then folds it to a link', async ({ page }) => {
    await visit(page, '/account/rehearsals')
    await expect(page.getByRole('heading', { name: 'Add to your calendar' })).toBeVisible()
    await page.getByRole('button', { name: 'Get my calendar address' }).click()
    const subscribe = page.getByRole('link', { name: 'Subscribe in my calendar' })
    await expect(subscribe).toBeVisible()
    // Having the address is not subscribing: the panel stays until a calendar fetches it (CF7).
    const feed = new URL((await subscribe.getAttribute('href'))!.replace(/^webcal:/, 'https:')).pathname
    await visit(page, '/account/rehearsals')
    await expect(page.getByRole('heading', { name: 'Add to your calendar' })).toBeVisible()
    expect((await page.request.get(feed)).status()).toBe(200)
    await visit(page, '/account/rehearsals')
    await expect(page.getByRole('heading', { name: 'Add to your calendar' })).toHaveCount(0)
    await expect(page.getByText('Your calls are in your calendar feed.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Your calendar address' })).toHaveAttribute('href', '/account/calendar')
    await noViolations(page)
  })
})
