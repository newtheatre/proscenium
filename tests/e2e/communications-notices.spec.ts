// Communications' notices (S2, S4, S5; COM-12, COM-15, COM-20, COM-21) in a real browser: the list, the
// New notice window's checks, the editor with core's live preview, the send step and a production's Messages tab.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const RUN = Date.now() % 100_000
const owner = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.modules.manage', 'core.production.create', 'core.production.edit', 'core.production.view'].map(ability => ({ ability, via: 'test' })) }
const sender = { kind: 'person', accountId: `acc_notice${RUN}`, name: 'Nia Notices', assurance: 'strong', reassertedAt: Date.now(), grants: ['communications.notice.send', 'communications.campaign.read', 'core.production.view'].map(ability => ({ ability, via: 'test' })) }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const shots = process.env.SHOTS_DIR
const name = `Doors late ${RUN}`
let campaignId = ''
let productionId = ''

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
const noViolations = async (page: Page) => {
  await page.mouse.move(0, 0)
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => null))))
  // The email in its sandboxed frame is core's renderer's, checked with core; axe cannot enter a sandbox.
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).exclude('iframe[sandbox]').analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}
const shot = async (page: Page, file: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${file}.png`, fullPage: true })
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(owner) })
  expect((await api.put('/api/core/modules/communications', { data: { on: true } })).status()).toBe(200)
  const production = (await (await api.post('/api/core/productions', { data: { title: `The Noticed Play ${RUN}`, kind: 'own' } })).json()).id as string
  productionId = production
  await api.dispose()
  const staff = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(sender) })
  const made = await staff.post('/api/communications/campaigns', { data: { name, source: 'communications.production-team', params: { production }, reason: 'schedule' }, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(made.status(), await made.text()).toBe(200)
  campaignId = (await made.json() as { campaignId: string }).campaignId
  await staff.dispose()
})

test.describe('someone sending a notice', () => {
  test.use(as(sender))

  test('sees the notices and checks the New notice window inline', async ({ page }) => {
    await visit(page, '/console/communications/notices')
    await expect(page.getByRole('heading', { level: 1, name: 'Notices' })).toBeVisible()
    await expect(page.getByRole('link', { name: new RegExp(name) })).toBeVisible()
    await noViolations(page)
    await page.getByRole('button', { name: 'New notice' }).click()
    const dialog = page.getByRole('dialog', { name: 'New notice' })
    await dialog.getByRole('button', { name: 'Write the message' }).click()
    await expect(dialog.getByText('This is needed.').first()).toBeVisible()
    await noViolations(page)
    await shot(page, 'notice-new')
  })

  test('writes the notice with a live preview and its checks, then reaches the send step', async ({ page }) => {
    await visit(page, `/console/communications/notices/${campaignId}`)
    await expect(page.getByText('Write a subject.')).toBeVisible()
    await page.getByLabel('Subject').fill('Doors open late tonight, {{ first_name }}')
    await page.getByLabel('Message', { exact: true }).fill('Hello {{ first_name | there }},\n\nDoors open at **8pm** tonight.\n\n---\n\n[See the times](https://example.org/times)')
    await expect(page.getByText('Give {{ first_name }} a word to use')).toBeVisible()
    await page.getByLabel('Subject').fill('Doors open late tonight')
    await expect(page.getByText('Ready to send.')).toBeVisible()
    const frame = page.frameLocator('iframe[title="The email as it will be sent"]')
    await expect(frame.getByText('Hello Nia,')).toBeVisible()
    await expect(frame.getByRole('link', { name: 'See the times' })).toBeVisible()
    await page.getByRole('tab', { name: 'Plain text' }).click()
    await expect(page.getByText('See the times: https://example.org/times')).toBeVisible()
    await page.getByRole('tab', { name: 'Inbox' }).click()
    await noViolations(page)
    await page.getByRole('tab', { name: 'Email' }).click()
    await shot(page, 'notice-editor')

    await page.getByRole('button', { name: 'Continue to send' }).click()
    const dialog = page.getByRole('dialog', { name: 'Send the notice' })
    await expect(dialog.getByText('This goes to 0 people')).toBeVisible()
    await dialog.getByRole('button', { name: 'Send to 0 people' }).click()
    await expect(dialog.getByText('This is needed.')).toBeVisible()
    await dialog.getByLabel('Send at a set time').check()
    await expect(dialog.getByRole('button', { name: 'Schedule for 0 people' })).toBeVisible()
    await noViolations(page)
    await shot(page, 'notice-send')
  })

  test('starts a notice from a production\'s Messages tab', async ({ page }) => {
    await visit(page, `/console/programme/productions/${productionId}`)
    await page.getByRole('tab', { name: 'Messages' }).click()
    await expect(page.getByRole('link', { name: new RegExp(name) })).toBeVisible()
    await page.getByRole('button', { name: 'New notice' }).click()
    const dialog = page.getByRole('dialog', { name: 'New notice' })
    await expect(dialog.getByText('Who it goes to', { exact: true })).toBeVisible()
    await expect(dialog.getByRole('combobox').first()).toBeVisible()
    await noViolations(page)
    await shot(page, 'notice-from-production')
  })

  test('fits a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await visit(page, `/console/communications/notices/${campaignId}`)
    await expect(page.getByLabel('Subject')).toHaveValue('Doors open late tonight')
    await noViolations(page)
    await shot(page, 'notice-editor-phone')
  })
})
