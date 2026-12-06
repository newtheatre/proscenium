// A production's Availability tab (AV-24) in a real browser: the person's own week on a read-only grid,
// the same as My availability's, rather than a list of busy days in words.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const stamp = Date.now() % 1_000_000
const grants = (abilities: string[]) => abilities.map(ability => ({ ability, via: 'test' }))
const manager = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), facts: ['core.member'], grants: grants(['core.modules.manage', 'core.settings.manage', 'core.production.create', 'productions.team.view']) }
const output = fileURLToPath(new URL('../../.output', import.meta.url))
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const write = async (api: APIRequestContext, method: 'post' | 'put', path: string, data: object) => {
  const response = await api[method](path, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(response.ok(), await response.text()).toBe(true)
  return response.json()
}
const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)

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

test.use(as(manager))
let slug = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  await write(api, 'put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  for (const id of ['productions', 'availability']) await write(api, 'put', `/api/core/modules/${id}`, { on: true })
  const production = await write(api, 'post', '/api/core/productions', { title: `Twelfth Night ${stamp}`, kind: 'own' })
  await write(api, 'post', '/api/availability/paint', { date: tomorrow, from: null, until: null, level: 'busy', target: 'days' })
  await api.dispose()
  const found = execFileSync('bunx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--persist-to', '../.wrangler/e2e', '--config', 'server/wrangler.json', '--json', '--command', `SELECT slug FROM core_productions WHERE id = '${production.id}'`], { cwd: output, encoding: 'utf8' })
  slug = (JSON.parse(found) as { results: { slug: string }[] }[])[0]!.results[0]!.slug
})

test('shows the person\'s own week on a read-only grid, with its key', async ({ page }) => {
  await visit(page, `/members/productions/${slug}?tab=availability.availability`)
  const glance = page.getByRole('group', { name: /^Your availability, / })
  await expect(glance.getByRole('gridcell', { name: /Busy$/ }).first()).toBeVisible()
  await expect(glance.getByRole('list', { name: 'Key' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Change my availability' })).toBeVisible()
  await noViolations(page)
})
