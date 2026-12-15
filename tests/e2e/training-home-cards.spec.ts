// Training's home cards (training-records part 5, core.home-card): training lapsing soon on the
// console home, and a person's own training running out on the members' home, each passing axe.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const manager = { kind: 'person', accountId: 'acc_traininghome_manager', name: 'Hal Home', assurance: 'strong', reassertedAt: stamp, grants: ['core.settings.manage', 'core.modules.manage', 'core.account.create', 'training.course.manage', 'training.course.view', 'training.record.view', 'training.record.award'].map(grant) }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const course = `Pyrotechnics ${stamp}`
let learner = {}

async function ok(api: APIRequestContext, method: 'post' | 'put', url: string, data: object) {
  const response = await api[method](url, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(response.ok(), `${url}: ${await response.text()}`).toBe(true)
  return await response.json()
}

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}

async function noViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
  await ok(api, 'put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await ok(api, 'put', '/api/core/modules/training', { on: true })
  const { courseId } = await ok(api, 'post', '/api/training/courses', { title: course, expires: true, validFor: 365 * 86_400 })
  await ok(api, 'put', `/api/training/courses/${courseId}/steps`, { steps: [{ kind: 'practical', title: 'Show you can do it' }] })
  await ok(api, 'post', `/api/training/courses/${courseId}/publish`, {})
  const { id } = await ok(api, 'post', '/api/core/accounts', { name: 'Hana Holder', address: `hana.${stamp}@example.org` })
  learner = { kind: 'person', accountId: id, name: 'Hana Holder', assurance: 'strong', reassertedAt: stamp, facts: ['core.member'], grants: [grant('training.course.view')] }
  await ok(api, 'post', `/api/training/courses/${courseId}/awards`, { accountId: id, reason: 'Trained before the system', expiresOn: new Date(stamp + 12 * 86_400_000).toISOString().slice(0, 10) })
  await api.dispose()
})

test('the console home counts training lapsing soon', async ({ page }) => {
  await page.setExtraHTTPHeaders(as(manager))
  await visit(page, '/console')
  await expect(page.getByText(/training records? lapses? in the next 30 days/)).toBeVisible()
  await noViolations(page)
  await page.getByRole('link', { name: 'See who' }).click()
  await expect(page).toHaveURL(/\/console\/training\/people\?view=lapsing/)
})

test('the members\' home says the person\'s training is running out', async ({ page }) => {
  await page.setExtraHTTPHeaders(as(learner))
  await visit(page, '/members')
  await expect(page.getByText(new RegExp(`${course} expires in \\d+ days`))).toBeVisible()
  await noViolations(page)
})
