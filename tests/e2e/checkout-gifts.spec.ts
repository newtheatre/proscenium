// A gift at online checkout, in a real browser (FR-14): with Fundraising's gift card on, Check and pay
// offers it beside the tickets; choosing one adds its line and raises the total and the Pay button,
// removing it puts both back, and Pay sends the gift with the total that includes it. With the card
// off, Check and pay is as it always was and sends exactly what it always has. The booking's page
// thanks the buyer for a gift paid with the tickets.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const person = (accountId: string, name: string, abilities: string[]) => ({ kind: 'person', accountId, name, assurance: 'strong', reassertedAt: Date.now(), grants: abilities.map(grant) })
const owner = person('acc_giftowner', 'Gift Owner', ['core.settings.manage', 'core.modules.manage', 'box-office.settings.manage', 'fundraising.settings.manage', 'core.vocabulary.manage'])
const manager = person('acc_giftmanager', 'Gift Manager', ['core.production.create', 'core.production.edit', 'core.production.publish', 'core.performance.schedule', 'core.venue.manage', 'box-office.performance.manage', 'box-office.pricing.manage', 'payments.provider.manage'])
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const base = { baseURL: 'http://localhost:8788' }
const stamp = Date.now() % 1_000_000
const title = `The Giving Show ${stamp}`
let performanceId = ''
const offer = { extra: 'fundraising', label: 'Add a gift to support the theatre', panel: 'FundraisingCheckoutGift', order: 10 }

async function post(api: APIRequestContext, path: string, data: unknown, method: 'post' | 'patch' = 'post') {
  const response = await api[method](path, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(response.ok(), `${path}: ${await response.text()}`).toBe(true)
  return response.json()
}

async function settings(playwright: { request: { newContext: (o: object) => Promise<APIRequestContext> } }, changes: { key: string, value: unknown }[]) {
  const api = await playwright.request.newContext({ ...base, ...as(owner) })
  const response = await api.put('/api/core/settings', { data: { changes, confirm: true } })
  expect(response.ok(), await response.text()).toBe(true)
  await api.dispose()
}

test.beforeAll(async ({ playwright }) => {
  const admin = await playwright.request.newContext({ ...base, ...as(owner) })
  await settings(playwright, [{ key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }, { key: 'core.rate-limits.write', value: { count: 10000, per: '1m' } }])
  for (const id of ['finance', 'payments', 'box-office', 'public-site', 'fundraising']) expect((await admin.put(`/api/core/modules/${id}`, { data: { on: true } })).ok()).toBe(true)
  const categories = await (await admin.get('/api/core/vocabularies/core.production-category')).json()
  await admin.dispose()
  await settings(playwright, [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'box-office.reservations.confirm-email', value: false }, { key: 'box-office.checkout.payment-timing', value: 'buyer-chooses' }])

  const api = await playwright.request.newContext({ ...base, ...as(manager) })
  const production = await post(api, '/api/core/productions', { title, kind: 'own' })
  await post(api, `/api/core/productions/${production.id}`, { summary: 'A show to give at.', categoryTermId: categories.terms[0].id, effectsConfirmedNone: true, advisoriesConfirmedNone: true }, 'patch')
  const venue = await post(api, '/api/core/venues', { name: `Giving Theatre ${stamp}` })
  const performance = await post(api, `/api/core/productions/${production.id}/performances`, { venueId: venue.venueId, spaceId: venue.spaceId, startsAt: Date.now() + 2 * 86_400_000, capacity: 100 })
  await post(api, `/api/core/performances/${performance.id}/schedule`, {})
  performanceId = performance.id
  const type = await post(api, '/api/box-office/ticket-types', { name: `Giving price ${stamp}` })
  const band = await post(api, `/api/box-office/productions/${production.id}/bands`, { name: 'Stalls' })
  expect((await api.put(`/api/box-office/performances/${performance.id}/sales`, { data: { pools: [{ bandId: band.bandId, capacity: 20 }] } })).ok()).toBe(true)
  await post(api, `/api/box-office/productions/${production.id}/prices`, { prices: [{ bandId: band.bandId, ticketTypeId: type.ticketTypeId, amountMinor: 1000 }] })
  await post(api, '/api/payments/providers', { provider: 'cash', label: `Giving cash ${stamp}`, channels: ['desk'], mode: 'live' })
  await post(api, `/api/box-office/performances/${performance.id}/sales/open`, {})
  await post(api, `/api/core/productions/${production.id}/publish`, {})
  await api.dispose()
})

// The other specs share this site: Fundraising and its gift card go off again, as a new site has them,
// so no other till or checkout meets a gift it does not expect.
test.afterAll(async ({ playwright }) => {
  await settings(playwright, [{ key: 'fundraising.checkout.enabled', value: false }])
  const admin = await playwright.request.newContext({ ...base, ...as(owner) })
  expect((await admin.put('/api/core/modules/fundraising', { data: { on: false } })).ok()).toBe(true)
  await admin.dispose()
})

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}

async function noViolations(page: Page) {
  // A chosen amount's button changes colour over a moment; judging its contrast midway would be wrong.
  await page.waitForFunction(() => document.getAnimations().length === 0)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

// This build has no card provider, so its baskets can only be reserved: the page is told the buyer may
// pay now, and given the offer the server makes with one. What the gift adds is the server's own answer.
async function payable(page: Page, offers: object[]) {
  await page.route('**/api/box-office/book/performances/*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...await response.json(), timing: 'buyer-chooses' } })
  })
  await page.route('**/api/box-office/baskets/*/extras', route => route.fulfill({ json: { offers } }))
}

/** Catches what Pay sends, and answers as the server does when the gift card has just been switched off. */
function caught(page: Page): { body: unknown } {
  const seen: { body: unknown } = { body: null }
  void page.route('**/api/box-office/baskets/*/checkout', (route) => {
    seen.body = route.request().postDataJSON()
    return route.fulfill({ status: 409, json: { code: 'fundraising.checkout.off', reason: 'Gifts are not taken at checkout here.', remedy: 'Remove the gift and try again.' } })
  })
  return seen
}

async function toCheckAndPay(page: Page, tickets: number) {
  await visit(page, `/book/a/${performanceId}`)
  for (let i = 0; i < tickets; i++) await page.getByRole('button', { name: 'Add a ticket' }).click()
  await page.getByRole('button', { name: `Continue with ${tickets} ticket${tickets > 1 ? 's' : ''}, £${tickets * 10}.00` }).click()
  await expect(page.getByRole('heading', { name: 'Check and pay' })).toBeVisible()
}

test('a buyer adds a gift at Check and pay, sees it in the total, takes it off, and pays with it', async ({ page, playwright }) => {
  await settings(playwright, [{ key: 'fundraising.checkout.enabled', value: true }])
  // The general fund is made when Fundraising is switched on, in the background.
  await expect.poll(async () => (await (await page.request.get('/api/fundraising/checkout/options?amountMinor=2000')).json()).options, { timeout: 30_000 }).not.toBeNull()
  await payable(page, [offer])
  const sent = caught(page)
  await toCheckAndPay(page, 2)
  const card = page.getByRole('region', { name: 'Add a gift to support the theatre' })
  await expect(card).toBeVisible()
  await expect(card.getByText('A gift goes to General fund.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pay £20.00', exact: true })).toBeVisible()
  await noViolations(page)

  // Chosen, the gift has its own line and the total and the Pay button include it.
  await card.getByRole('button', { name: '£5.00' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Gift to General fund' })).toContainText('£5.00')
  await expect(page.getByRole('button', { name: 'Pay £25.00', exact: true })).toBeVisible()
  // Reserving takes the tickets alone, and says so.
  await expect(page.getByRole('button', { name: 'Reserve and pay £20.00 at the box office' })).toBeVisible()
  await expect(page.getByText('is only taken when you pay now', { exact: false })).toBeVisible()
  await noViolations(page)

  // Removed, everything else is as it was.
  await card.getByRole('button', { name: 'Remove the gift' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Gift to General fund' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Pay £20.00', exact: true })).toBeVisible()

  await card.getByRole('button', { name: '£10.00' }).click()
  await expect(page.getByRole('button', { name: 'Pay £30.00', exact: true })).toBeVisible()
  await page.getByLabel('Your name').fill('Giving Buyer')
  await page.getByLabel('Email address').fill(`giving.buyer.${stamp}@example.org`)
  await page.getByRole('button', { name: 'Pay £30.00', exact: true }).click()
  await expect(page.getByText('Gifts are not taken at checkout here.')).toBeVisible()
  expect(sent.body).toEqual({ expectedTotalMinor: 3000, email: `giving.buyer.${stamp}@example.org`, name: 'Giving Buyer', extras: [{ extra: 'fundraising', input: { amountMinor: 1000, giftAid: null } }] })
  // Refused for the gift, the card is cleared so the tickets can be paid for on their own.
  await expect(page.getByRole('button', { name: 'Pay £20.00', exact: true })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Gift to General fund' })).toHaveCount(0)
})

test('with the gift card off, Check and pay offers nothing and sends what it always has', async ({ page, playwright }) => {
  await settings(playwright, [{ key: 'fundraising.checkout.enabled', value: false }])
  await payable(page, [])
  const sent = caught(page)
  await toCheckAndPay(page, 1)
  await expect(page.getByRole('button', { name: 'Pay £10.00', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Add a gift to support the theatre' })).toHaveCount(0)
  await expect(page.getByText('is only taken when you pay now', { exact: false })).toHaveCount(0)
  await page.getByLabel('Your name').fill('Plain Buyer')
  await page.getByLabel('Email address').fill(`plain.buyer.${stamp}@example.org`)
  await page.getByRole('button', { name: 'Pay £10.00', exact: true }).click()
  await expect.poll(() => sent.body).toEqual({ expectedTotalMinor: 1000, email: `plain.buyer.${stamp}@example.org`, name: 'Plain Buyer' })
})

test('the booking thanks the buyer for a gift paid with the tickets, and counts it in the total', async ({ page }) => {
  const line = (n: number) => ({ id: `orl_gift${n}`, performanceId, bandId: 'bnd_gift', ticketTypeId: 'tty_gift', ticketType: `Giving price ${stamp}`, band: null, amountMinor: 1000, unnamed: true })
  const booking = { orderId: 'ord_gift', reference: 'GIFT-PAID', state: 'confirmed', currency: 'GBP', totalMinor: 2000, amountDueMinor: 0, releaseAt: null, lines: [line(1), line(2)], buyerCancel: null, extras: [{ label: 'Thank you for your gift to General fund', amountMinor: 500 }] }
  await page.route('**/api/box-office/orders/link', route => route.fulfill({ json: booking }))
  await visit(page, '/book/basket')
  await page.evaluate(() => (window as unknown as { useNuxtApp: () => { $router: { push: (to: string) => Promise<void> } } }).useNuxtApp().$router.push('/book/order/gift-link'))
  await expect(page.getByRole('heading', { name: 'Your booking' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Thank you for your gift to General fund' })).toContainText('£5.00')
  await expect(page.getByRole('listitem').filter({ hasText: 'Total' })).toContainText('£25.00')
  await noViolations(page)
})
