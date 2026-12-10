// A production's People tab (UI-47): with Productions on, the team and the credits are one list in
// Credits' place, and the old addresses of both tabs open it.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const stamp = Date.now() % 1_000_000
const grants = (abilities: string[]) => abilities.map(ability => ({ ability, via: 'test' }))
const producer = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), grants: grants(['core.modules.manage', 'core.settings.manage', 'core.production.view', 'core.production.create', 'core.production.edit', 'productions.team.view', 'productions.team.manage', 'productions.position.manage']) }
const actor = { accountId: `acc_ppl${stamp}`, name: `Grace Holloway ${stamp}` }
const playwright = `Sophie Treadwell ${stamp}`
const output = fileURLToPath(new URL('../../.output', import.meta.url))
const as = (who: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(who) } })
const write = async (api: APIRequestContext, method: 'post' | 'put', path: string, data: object) => {
  const response = await api[method](path, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(response.ok(), await response.text()).toBe(true)
  return response.json()
}
let productionId = ''
let section = ''

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}

test.beforeAll(async ({ playwright: pw }) => {
  const t0 = Date.now() - 60_000
  execFileSync('bunx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--persist-to', '../.wrangler/e2e', '--config', 'server/wrangler.json', '--command', `INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES ('${actor.accountId}', '${actor.name}', 'self', ${t0}, ${t0})`], { cwd: output, stdio: 'pipe' })
  const api = await pw.request.newContext({ baseURL: 'http://localhost:8788', ...as(producer) })
  await write(api, 'put', '/api/core/settings', { changes: [{ key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await write(api, 'put', '/api/core/modules/productions', { on: true })
  productionId = (await write(api, 'post', '/api/core/productions', { title: `Machinal ${stamp}`, kind: 'own' })).id
  const { departments } = await (await api.get('/api/productions/positions')).json() as { departments: { id: string }[] }
  const role = await write(api, 'post', '/api/productions/positions', { name: `Young Woman ${stamp}`, departmentTermId: departments[0]!.id })
  await write(api, 'post', `/api/productions/${productionId}/team`, { accountId: actor.accountId, positionId: role.id, credit: true })
  // The credit-only person goes in the team member's own section, so the two share a list.
  const { credits, sections } = await (await api.get(`/api/core/productions/${productionId}/credits`)).json() as { credits: { sectionTermId: string }[], sections: { id: string, label: string }[] }
  section = sections.find(s => s.id === credits[0]!.sectionTermId)!.label
  await write(api, 'post', `/api/core/productions/${productionId}/credits`, { creditedName: playwright, role: 'Playwright', sectionTermId: credits[0]!.sectionTermId, visibility: 'public', accountId: null })
  await api.dispose()
})
test.use(as(producer))

test('the old Credits address opens People, where a team member and a credit-only person share one list', async ({ page }) => {
  await visit(page, `/console/programme/productions/${productionId}?tab=credits`)
  await expect(page.getByRole('tab', { name: 'People' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('tab', { name: 'Credits' })).toHaveCount(0)
  const list = page.getByRole('list', { name: section, exact: true })
  await expect(list.getByRole('listitem').filter({ hasText: actor.name })).toContainText(`Young Woman ${stamp}`)
  await expect(list.getByRole('listitem').filter({ hasText: playwright })).toContainText('Credit only')
  await expect(page.getByRole('button', { name: `Actions for ${playwright}` })).toBeVisible()
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
})

test('the old Team address opens People too, and it fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await visit(page, `/console/programme/productions/${productionId}?tab=productions.team`)
  await expect(page.getByRole('tab', { name: 'People' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: 'Add a person' })).toBeVisible()
  await expect(page.getByRole('button', { name: `Actions for ${actor.name}` })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
