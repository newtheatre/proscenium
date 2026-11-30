// Communications' Subscribers (S8; COM-10, COM-11) in a real browser: a list's subscribers page, its
// empty state, and the Add a person window asking how consent was given.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const owner = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.modules.manage', 'core.settings.manage'].map(ability => ({ ability, via: 'test' })) }
const staff = { kind: 'person', accountId: `acc_comms${Date.now() % 1_000_000}`, name: 'Cass Comms', assurance: 'strong', reassertedAt: Date.now(), grants: ['communications.list.manage', 'communications.subscriber.manage', 'communications.subscriber.export', 'core.account.search'].map(ability => ({ ability, via: 'test' })) }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const shots = process.env.SHOTS_DIR

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
const noViolations = async (page: Page) => {
  await page.mouse.move(0, 0)
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => null))))
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true })
}

test.describe.configure({ mode: 'serial' })

const name = `Subscribers ${Date.now() % 100_000}`
let listId = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(owner) })
  expect((await api.put('/api/core/modules/communications', { data: { on: true } })).status()).toBe(200)
  await api.dispose()
  const staffApi = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(staff) })
  const made = await staffApi.post('/api/communications/lists', { data: { key: `subscribers-${Date.now() % 100_000}`, name, side: 'audience', joinMode: 'open' }, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(made.status(), await made.text()).toBe(200)
  listId = (await made.json() as { listId: string }).listId
  await staffApi.dispose()
})

test.describe('staff with the subscribers', () => {
  test.use(as(staff))

  test('open the subscribers from the list, and the window that adds a person', async ({ page }) => {
    await visit(page, `/console/communications/lists/${listId}`)
    await page.getByRole('link', { name: /See subscribers/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: `Subscribers to ${name}` })).toBeVisible()
    await expect(page.getByText('Nobody here')).toBeVisible()
    await noViolations(page)
    await shot(page, 'subscribers')
    await page.getByRole('button', { name: 'Add a person' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add a person' })
    await expect(dialog.getByLabel('How did they give their consent?')).toBeVisible()
    await dialog.getByRole('button', { name: 'Add a person' }).click()
    await expect(dialog.getByLabel('How did they give their consent?')).toHaveAttribute('aria-invalid', 'true')
    await noViolations(page)
    await shot(page, 'subscribers-add')
  })
})
