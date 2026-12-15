// Communications' pages for subscribers (S12, S14, S15; COM-04, COM-06, COM-07) in a real browser:
// My account's mailing lists with a switch per list, and the link pages' one answer for a bad link.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const owner = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.modules.manage', 'core.settings.manage', 'communications.list.manage'].map(ability => ({ ability, via: 'test' })) }
const reader = { kind: 'person', accountId: `acc_reader${Date.now() % 1_000_000}`, name: 'Robin Reader', assurance: 'strong', reassertedAt: Date.now(), grants: [] }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const shots = process.env.SHOTS_DIR
const listName = `Season news ${Date.now() % 100_000}`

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

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(owner) })
  expect((await api.put('/api/core/modules/communications', { data: { on: true } })).status()).toBe(200)
  const key = `season-news-${Date.now() % 100_000}`
  const made = await api.post('/api/communications/lists', { data: { key, name: listName, side: 'audience', joinMode: 'open', description: 'What is on next, a month at a time.' }, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(made.status(), await made.text()).toBe(200)
  const { listId } = await made.json() as { listId: string }
  expect((await api.post(`/api/communications/lists/${listId}/wordings`, { data: { text: 'Send me news of shows and offers.' }, headers: { 'idempotency-key': crypto.randomUUID() } })).status()).toBe(200)
  await api.dispose()
})

test.describe('a signed-in person', () => {
  test.use(as(reader))

  test('joins and leaves a list from My account', async ({ page }) => {
    await visit(page, '/account/mailing-lists')
    await expect(page.getByRole('heading', { level: 1, name: 'Mailing lists' })).toBeVisible()
    const toggle = page.getByRole('switch', { name: listName })
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByText('Send me news of shows and offers.')).toBeVisible()
    await noViolations(page)
    await toggle.click()
    await expect(page.getByText(`You have joined ${listName}`, { exact: true })).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await shot(page, 'my-mailing-lists')
    await toggle.click()
    await expect(page.getByText(`You have left ${listName}`, { exact: true })).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await visit(page, '/account/mailing-lists')
    await noViolations(page)
    await shot(page, 'my-mailing-lists-phone')
  })
})

test.describe('someone following a link', () => {
  test('a confirm link that does not work offers a new one, and says the same whatever happens', async ({ page }) => {
    await visit(page, '/mailing/confirm/not-a-real-token')
    await expect(page.getByRole('heading', { level: 1, name: 'Confirm your mailing list' })).toBeVisible()
    await noViolations(page)
    await shot(page, 'mailing-confirm')
    await page.getByRole('button', { name: 'Yes, send it to me' }).click()
    await expect(page.getByText('This link does not work any more.')).toBeVisible()
    await page.getByRole('button', { name: 'Send me a new link' }).click()
    await expect(page.getByText('If that sign-up is still waiting')).toBeVisible()
    await noViolations(page)
  })

  test('a manage link that does not work gets the one answer', async ({ page }) => {
    await visit(page, '/mailing/manage/not.a.real.token')
    await expect(page.getByText('This link does not work any more.')).toBeVisible()
    await noViolations(page)
  })
})
