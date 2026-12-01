// A festival site before its first festival is announced (TT-11): Events says the programme is not
// out yet rather than answering not found, and a theatre site still has no Events page.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const owner = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.modules.manage', 'core.settings.manage', 'festival.settings.manage'].map(grant) }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })

async function shape(playwright: typeof import('@playwright/test'), value: 'theatre' | 'festival') {
  const admin = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(owner) })
  for (const id of ['public-site', 'festival']) expect((await admin.put(`/api/core/modules/${id}`, { data: { on: true } })).status()).toBe(200)
  const saved = await admin.put('/api/core/settings', { data: { changes: [{ key: 'festival.site.shape', value }], confirm: true } })
  expect(saved.status(), await saved.text()).toBe(200)
  await admin.dispose()
}

async function visit(page: Page, url: string) {
  const response = await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
  return response
}

test.describe.configure({ mode: 'serial' })
test.afterAll(async ({ playwright }) => shape(playwright, 'theatre'))

test('a theatre site has no Events page while no festival is announced', async ({ page, playwright }) => {
  await shape(playwright, 'theatre')
  expect((await visit(page, '/events'))?.status()).toBe(404)
})

test('a festival site says the programme is not out yet before its first festival is announced', async ({ page, playwright }) => {
  await shape(playwright, 'festival')
  const current = await (await page.request.get('/api/festival/public/site/current')).json()
  expect(current).toEqual({ shape: 'festival', festival: null })
  expect((await visit(page, '/events'))?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'Events', level: 1 })).toBeVisible()
  await expect(page.getByText('No programme yet')).toBeVisible()
  await expect(page.getByText('The events will be here once the festival is announced.')).toBeVisible()
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(v => v.id)).toEqual([])
})
