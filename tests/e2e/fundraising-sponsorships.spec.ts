// Sponsorships' search (C11): kept in the address, so a reload keeps it; a search that matches nothing
// says so and clears back to every sponsorship. Withdrawing one asks why and shows it after (S5).
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const stamp = Date.now()
const grant = (ability: string) => ({ ability, via: 'test' })
const manager = { kind: 'person', accountId: `acc_sponsors_${stamp}`, name: 'Sam Sponsors', assurance: 'strong', reassertedAt: stamp, grants: ['core.modules.manage', 'core.settings.manage', 'fundraising.sponsorship.view', 'fundraising.sponsorship.manage'].map(grant) }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const day = (offset: number) => new Date(stamp + offset * 86_400_000).toISOString().slice(0, 10)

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

let withdrawing = ''
test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  const send = async (method: 'put' | 'post', url: string, data: object) => {
    const response = await api[method](url, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.ok(), `${url}: ${await response.text()}`).toBe(true)
    return await response.json() as { sponsorshipId?: string }
  }
  await send('put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await send('put', '/api/core/modules/fundraising', { on: true })
  const sponsorship = (sponsorName: string) => ({ sponsorName, contactName: null, contactEmail: null, levelTermId: null, covers: 'theatre', seasonId: null, productionId: null, amountMinor: 50000, inKind: null, startsOn: day(1), endsOn: day(365), acknowledge: false, link: null, lookedAfterBy: null, note: null })
  await send('post', '/api/fundraising/sponsorships', sponsorship(`Arden Bakery ${stamp}`))
  await send('post', '/api/fundraising/sponsorships', sponsorship(`Brook Printers ${stamp}`))
  withdrawing = (await send('post', '/api/fundraising/sponsorships', sponsorship(`Cedar Joinery ${stamp}`))).sponsorshipId!
  await api.dispose()
})
test.use(as(manager))

test('searches sponsorships, keeps the search in the address and clears a search that matches nothing', async ({ page }) => {
  await visit(page, '/console/fundraising/sponsorships')
  await page.getByRole('button', { name: 'Search by sponsor, level or what it covers' }).click()
  await page.getByRole('searchbox', { name: 'Search by sponsor, level or what it covers' }).fill(`arden bakery ${stamp}`)
  await expect(page).toHaveURL(/[?&]q=arden/)
  await expect(page.getByText(`Arden Bakery ${stamp}`)).toBeVisible()
  await expect(page.getByText(`Brook Printers ${stamp}`)).toHaveCount(0)
  await noViolations(page)

  await visit(page, `/console/fundraising/sponsorships?q=nobody-${stamp}`)
  await expect(page.getByText(`No sponsorship matches “nobody-${stamp}”.`)).toBeVisible()
  await page.getByRole('button', { name: 'Clear the search' }).click()
  await expect(page.getByText(`Brook Printers ${stamp}`)).toBeVisible()
})

test('withdraws a sponsorship only with a reason, and shows the reason afterwards', async ({ page }) => {
  await visit(page, `/console/fundraising/sponsorships/${withdrawing}`)
  await page.getByRole('button', { name: /More actions/ }).click()
  await page.getByRole('menuitem', { name: 'Withdraw' }).click()
  const dialog = page.getByRole('dialog', { name: `Withdraw the sponsorship by Cedar Joinery ${stamp}` })
  await expect(dialog).toBeVisible()
  await noViolations(page)
  await dialog.getByRole('button', { name: 'Withdraw sponsorship' }).click()
  await expect(dialog.getByText('This is needed.')).toBeVisible()
  await dialog.getByRole('textbox', { name: /Why it was withdrawn/ }).fill('They moved their budget to a festival.')
  await dialog.getByRole('button', { name: 'Withdraw sponsorship' }).click()
  await expect(page.getByText('Sponsorship withdrawn', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Details' }).click()
  await expect(page.getByText('They moved their budget to a festival.')).toBeVisible()
  await noViolations(page)
})
