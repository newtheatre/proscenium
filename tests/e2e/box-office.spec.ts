// The desk in a real browser: Sell is the till with Box office's panel first. A seller sells
// tickets to somebody at the desk for cash, then finds a reservation by its reference and takes
// payment for it, and the screen has no accessibility violations on the way.
import { test, expect, type APIRequestContext, type ConsoleMessage, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const person = (accountId: string, name: string, abilities: string[]) => ({ kind: 'person', accountId, name, assurance: 'strong', reassertedAt: Date.now(), grants: abilities.map(grant) })
const owner = person('acc_deskowner', 'Desk Owner', ['core.settings.manage', 'core.modules.manage', 'box-office.settings.manage', 'payments.settings.manage'])
const manager = person('acc_deskmanager', 'Desk Manager', ['core.production.create', 'core.production.edit', 'core.performance.schedule', 'core.venue.manage', 'box-office.performance.manage', 'box-office.pricing.manage', 'payments.provider.manage', 'box-office.pass.manage'])
const seller = person('acc_sallyseller', 'Sally Seller', ['payments.session.open', 'payments.attempt.attest', 'box-office.order.view', 'box-office.order.sell', 'box-office.order.take-payment'])
const office = person('acc_officeboss', 'Office Boss', ['payments.session.open', 'payments.attempt.attest', 'box-office.order.view', 'box-office.performance.manage', 'box-office.pricing.manage', 'box-office.ticket.admit', 'box-office.order.exchange', 'box-office.report.export', 'promotions.promotion.manage'])
const producer = person('acc_compproducer', 'Pat Producer', ['box-office.comp.request'])
const canceller = person('acc_deskcanceller', 'Cass Canceller', ['box-office.order.view', 'box-office.order.cancel', 'box-office.order.refund'])
const approver = person('acc_compapprover', 'Alex Approver', ['box-office.comp.request', 'box-office.comp.approve'])
const deskComper = person('acc_deskcomper', 'Dee Desk', ['box-office.order.view', 'box-office.order.take-payment', 'box-office.comp.request'])
const figures = person('acc_compfigures', 'Fran Figures', ['box-office.comp.request', 'box-office.report.view', 'box-office.order.view'])
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const key = () => ({ 'idempotency-key': crypto.randomUUID() })
// Names are unique to a run, so a retry in a fresh worker can set the stage again.
const stamp = Date.now() % 1_000_000
const typeName = `Desk price ${stamp}`
let reference = ''
let swapping = ''
let group = ''
let amending = ''
let unfinished = ''
let cancelling = ''
const premiumName = `Premium ${stamp}`
let premium = { bandId: '', ticketTypeId: '' }
let performanceId = ''
const passName = `Desk season pass ${stamp}`
let passCode = ''

async function post(api: APIRequestContext, path: string, data: unknown, headers: Record<string, string> = {}) {
  const response = await api.post(path, { data, headers: { ...key(), ...headers } })
  expect(response.ok(), `${path}: ${await response.text()}`).toBe(true)
  return response.json()
}

test.beforeAll(async ({ playwright }) => {
  const base = { baseURL: 'http://localhost:8788' }
  const settings = await playwright.request.newContext({ ...base, ...as(owner) })
  const set = async (changes: { key: string, value: unknown }[]) => {
    const response = await settings.put('/api/core/settings', { data: { changes, confirm: true } })
    expect(response.ok(), await response.text()).toBe(true)
  }
  await set([{ key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }])
  // The till posts a sale to the ledger, which dates it in the theatre's time zone.
  await set([{ key: 'core.locale.time-zone', value: 'Europe/London' }])
  for (const id of ['finance', 'payments', 'box-office', 'promotions']) expect((await settings.put(`/api/core/modules/${id}`, { data: { on: true } })).ok()).toBe(true)
  await set([{ key: 'box-office.reservations.confirm-email', value: false }, { key: 'box-office.checkout.payment-timing', value: 'buyer-chooses' }])
  await settings.dispose()

  const api = await playwright.request.newContext({ ...base, ...as(manager) })
  const production = await post(api, '/api/core/productions', { title: 'The Desk Show', kind: 'own' })
  const venue = await post(api, '/api/core/venues', { name: `Desk Theatre ${stamp}` })
  const performance = await post(api, `/api/core/productions/${production.id}/performances`, { venueId: venue.venueId, spaceId: venue.spaceId, startsAt: Date.now() + 86_400_000, capacity: 100 })
  await post(api, `/api/core/performances/${performance.id}/schedule`, {})
  performanceId = performance.id
  const type = await post(api, '/api/box-office/ticket-types', { name: typeName })
  // The theatre's usual ticket preset, if another test left one, may have made Stalls already.
  const existing = (await (await api.get(`/api/box-office/productions/${production.id}/bands`)).json()).bands.find((b: { name: string }) => b.name === 'Stalls')
  const band = existing ? { bandId: existing.id as string } : await post(api, `/api/box-office/productions/${production.id}/bands`, { name: 'Stalls' })
  expect((await api.put(`/api/box-office/performances/${performance.id}/sales`, { data: { pools: [{ bandId: band.bandId, capacity: 20 }] } })).ok()).toBe(true)
  const dearer = await post(api, '/api/box-office/ticket-types', { name: premiumName })
  premium = { bandId: band.bandId, ticketTypeId: dearer.ticketTypeId }
  await post(api, `/api/box-office/productions/${production.id}/prices`, { prices: [{ bandId: band.bandId, ticketTypeId: type.ticketTypeId, amountMinor: 1200 }, { bandId: band.bandId, ticketTypeId: dearer.ticketTypeId, amountMinor: 1500 }] })
  await post(api, '/api/payments/providers', { provider: 'cash', label: 'Desk cash', channels: ['desk'], mode: 'live' })
  await post(api, `/api/box-office/performances/${performance.id}/sales/open`, {})
  // A season pass covering the show, on sale at the box office, and one already given and paid for.
  const passType = await post(api, '/api/box-office/pass-types', { name: passName, covers: 'productions', productionIds: [production.id], perShow: 'once', onSale: true, prices: [{ name: 'Adult', amountMinor: 3000 }] })
  const passPriceId = (await (await api.get('/api/box-office/pass-types')).json()).rows.find((t: { id: string }) => t.id === passType.id).prices[0].id
  passCode = (await post(api, `/api/box-office/pass-types/${passType.id}/passes`, { passPriceId, settled: true })).code
  await api.dispose()

  // Each reservation is made by its own guest buyer, in a browser of their own. One person may only
  // reserve so many tickets for a performance. A context made here takes the file's `use` options,
  // so without clearing the headers every buyer would be the seller signed in, one person.
  const basketFor = async (quantity: number) => {
    const buyer = await playwright.request.newContext({ ...base, extraHTTPHeaders: {} })
    const basket = await post(buyer, '/api/box-office/baskets', { performanceId: performance.id, lines: [{ bandId: band.bandId, ticketTypeId: type.ticketTypeId, quantity }] })
    return { buyer, basket }
  }
  const reserve = async (held: Awaited<ReturnType<typeof basketFor>>, who: string) => {
    const { buyer, basket } = held
    const reserved = await post(buyer, `/api/box-office/baskets/${basket.orderId}/reserve`, { expectedTotalMinor: basket.totalMinor, email: `desk.${who.toLowerCase()}.${stamp}@example.org`, name: `Desk ${who}` }, { 'x-basket-token': basket.token })
    await buyer.dispose()
    expect(reserved.state).toBe('reserved')
    return reserved.reference as string
  }
  // Somebody reserves one ticket online, to pay for on arrival.
  reference = await reserve(await basketFor(1), 'Buyer')
  // And another, to pay for and then exchange for a dearer ticket.
  swapping = await reserve(await basketFor(1), 'Swapper')
  // And three for a group who will pay separately.
  group = await reserve(await basketFor(3), 'Group')
  // And two for a couple who turn up wanting something different; their basket is made before the next one's.
  const couple = await basketFor(2)
  unfinished = await reserve(await basketFor(1), 'Unfinished')
  amending = await reserve(couple, 'Couple')
  // And two that are cancelled from the order page.
  cancelling = await reserve(await basketFor(2), 'Cancelling')

  const till = await playwright.request.newContext({ ...base, ...as(seller) })
  expect([200, 409]).toContain((await till.post('/api/payments/sessions', { data: { pointLabel: 'Box office desk' }, headers: key() })).status())
  await till.dispose()
})
test.use(as(seller))

async function visit(page: Page, url: string) {
  const response = await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
  return response
}

/** The receipt's first way to pay, which carries the total. */
const payButton = (page: Page, amount: string) => page.getByRole('button', { name: new RegExp(` · ${amount.replace('.', '\\.')}$`) })
/** Paying by cash from the receipt: one press makes the sale and asks for the cash. Other browser tests may have added a cash drawer too. */
const cash = (page: Page) => page.getByRole('button', { name: /^Cash( ·|$)/ }).first()

async function noViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

async function payCash(page: Page, amount: string, afterSale?: () => Promise<void>) {
  await cash(page).click()
  await expect(page.getByText(`Payment in progress: ${amount} to take`)).toBeVisible()
  await page.getByRole('button', { name: 'Cash taken' }).click()
  // The till says so once.
  await expect(page.getByText(`Paid ${amount}`, { exact: true })).toHaveCount(1)
  // The sale stays on screen, with its booking, until the next customer.
  await expect(page.getByRole('heading', { name: /^Booking / })).toBeVisible()
  await afterSale?.()
  await page.getByRole('button', { name: 'Next customer' }).click()
  await expect(page.getByText('Nothing added yet.')).toBeVisible()
}

test('Sell sells tickets at the desk for cash', async ({ page }) => {
  const response = await visit(page, '/console/box-office/sell')
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1, name: 'Sell' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sell' }).first()).toBeVisible()
  // A tile for each kind of ticket; each tap adds one, and the receipt holds how many.
  // The show has one price throughout, so its one section goes unnamed.
  const tile = page.getByRole('button', { name: new RegExp(`^${typeName}\\s*£12\\.00\\s*add one$`) })
  // How many are left shows beside the performance, and counts what the sale holds only once sold.
  const left = page.getByText(/^\d+ left$/)
  const before = Number((await left.textContent())!.match(/(\d+) left/)![1])
  await tile.click()
  await tile.click()
  await page.getByRole('checkbox', { name: 'Admit now' }).check()
  await expect(payButton(page, '£24.00')).toBeEnabled()
  await noViolations(page)
  await payCash(page, '£24.00', async () => {
    // The tickets print from the sale: a page of their own, one ticket to a block, each with its code.
    const reference = (await page.getByRole('heading', { name: /^Booking / }).textContent())!.replace(/^Booking /, '').trim()
    const [printout] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: 'Print tickets' }).click()])
    await expect(printout.getByRole('heading', { level: 1, name: `Tickets for ${reference}` })).toBeVisible()
    const tickets = printout.getByRole('list', { name: 'Tickets' }).getByRole('listitem')
    await expect(tickets).toHaveCount(2)
    await expect(tickets.first()).toContainText('The Desk Show')
    await expect(tickets.first()).toContainText(typeName)
    await expect(tickets.first()).toContainText(`Booking ${reference}`)
    await expect(printout.getByRole('img', { name: `Ticket code ${reference}-1` })).toBeVisible()
    await expect(printout.getByRole('img', { name: `Ticket code ${reference}-2` })).toBeVisible()
    await noViolations(printout)
    // On paper only the tickets show: the buttons stay on screen.
    await printout.emulateMedia({ media: 'print' })
    await expect(printout.getByRole('button', { name: 'Print' })).toBeHidden()
    await expect(printout.getByText(/^Printed /)).toBeVisible()
    await expect(printout.getByRole('heading', { level: 1, name: `Tickets for ${reference}` })).toHaveCount(1)
    await expect(tickets).toHaveCount(2)
    await printout.close()
  })
  // Back for the next customer, the panel shows what is left after the sale without a reload.
  await expect(tile).toBeVisible()
  await expect(left).toHaveText(`${before - 2} left`)
})

test('Sell books a pass\'s entry from the find box without the till, and sells a new pass with a booking', async ({ page }) => {
  await visit(page, '/console/box-office/sell')
  // A pass typed in the find box adds its entry for tonight: there is nothing to pay, so it is booked beside the till's ways to pay.
  await page.getByRole('textbox', { name: 'Booking reference, desk code, name or pass' }).fill(passCode.toLowerCase())
  await page.getByRole('button', { name: 'Find' }).click()
  await expect(page.getByText(`${passName} · No holder named`).first()).toBeVisible()
  await expect(page.getByText('One entry for tonight is in the sale.')).toBeVisible()
  await noViolations(page)
  await page.getByRole('button', { name: 'Book the entry' }).click()
  await expect(page.getByText(/^Booked as /)).toBeVisible()
  // The same pass again is turned away for this performance, saying why; nothing joins the sale.
  await page.getByRole('textbox', { name: 'Booking reference, desk code, name or pass' }).fill(passCode)
  await page.getByRole('button', { name: 'Find' }).click()
  await expect(page.getByText('This pass already has a ticket for this performance.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Dismiss' }).first().click()
  // A new pass sold with tonight's entry: the pass's price is the sale.
  await page.getByRole('button', { name: 'Sell a pass' }).click()
  await expect(page.getByRole('checkbox', { name: 'Use one entry tonight' })).toBeChecked()
  await page.getByRole('button', { name: 'Add to sale' }).click()
  await expect(page.getByText(`New ${passName}, Adult, with 1 entry tonight · No holder named`)).toBeVisible()
  await expect(payButton(page, '£30.00')).toBeEnabled()
  await noViolations(page)
  await payCash(page, '£30.00', async () => {
    // Nobody was named for it, so its code is shown to hand over.
    await expect(page.getByRole('list', { name: 'Passes' })).toContainText(`${passName}, Adult · No holder named`)
    await expect(page.getByRole('list', { name: 'Passes' })).toContainText(/PASS-[A-Z0-9]{4}-[A-Z0-9]{4}/)
  })
})

test('Sell finds a reservation by its reference and takes payment for it', async ({ page }) => {
  await visit(page, '/console/box-office/sell')
  await page.getByLabel(/^Booking reference, desk code, name or pass/).fill(reference.toLowerCase())
  await page.getByRole('button', { name: 'Find' }).click()
  await expect(page.getByRole('heading', { name: `Booking ${reference}` })).toBeVisible()
  await expect(page.getByText('Reserved, not paid')).toBeVisible()
  await expect(page.getByText('To pay: £12.00')).toBeVisible()
  await expect(payButton(page, '£12.00')).toBeEnabled()
  await noViolations(page)
  await payCash(page, '£12.00')
  // Found again, it is paid for.
  await page.getByRole('button', { name: 'Find' }).click()
  await expect(page.getByText('Nothing to pay.')).toBeVisible()
})

test('a payment left by a reload is picked up again, and another till can cancel it to take the booking', async ({ page, browser }) => {
  await visit(page, '/console/box-office/sell')
  await page.getByLabel(/^Booking reference, desk code, name or pass/).fill(unfinished)
  await page.getByRole('button', { name: 'Find' }).click()
  await cash(page).click()
  await expect(page.getByText('Payment in progress: £12.00 to take')).toBeVisible()
  // Reloaded mid-payment: the till carries on with the same payment.
  await page.reload()
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
  await expect(page.getByText('A payment of £12.00 was not finished').first()).toBeVisible()
  await expect(page.getByText('Payment in progress: £12.00 to take')).toBeVisible()

  // Someone at another till finds the booking waiting on it, and cancels that payment to take it themselves.
  const officeContext = await browser.newContext(as(office))
  const other = await officeContext.newPage()
  await visit(other, '/console/box-office/sell')
  await other.getByLabel(/^Booking reference, desk code, name or pass/).fill(unfinished)
  await other.getByRole('button', { name: 'Find' }).click()
  await expect(other.getByText('A payment was started and not finished')).toBeVisible()
  await noViolations(other)
  await other.getByRole('button', { name: 'Cancel that payment' }).click()
  await expect(other.getByText('Reserved, not paid')).toBeVisible()
  await expect(payButton(other, '£12.00')).toBeEnabled()
  await officeContext.close()
})

test('Sell splits a reservation so one of a group pays for their own tickets', async ({ page }) => {
  await visit(page, '/console/box-office/sell')
  await page.getByLabel(/^Booking reference, desk code, name or pass/).fill(group)
  await page.getByRole('button', { name: 'Find' }).click()
  await expect(page.getByText('To pay: £36.00')).toBeVisible()
  await page.getByRole('button', { name: 'Pay for some of these' }).click()
  const boxes = page.getByRole('checkbox', { name: /, £12\.00$/ })
  await expect(boxes).toHaveCount(3)
  await boxes.nth(0).check()
  await expect(page.getByRole('button', { name: 'Pay for 1 separately' })).toBeEnabled()
  await noViolations(page)
  await page.getByRole('button', { name: 'Pay for 1 separately' }).click()
  await expect(page.getByText(`The rest stay reserved on ${group}, £24.00 still to pay.`)).toBeVisible()
  await expect(page.getByRole('heading', { name: `Booking ${group}` })).toHaveCount(0)
  await expect(page.getByText('To pay: £12.00')).toBeVisible()
  await payCash(page, '£12.00')

  await page.getByLabel(/^Booking reference, desk code, name or pass/).fill(group)
  await page.getByRole('button', { name: 'Find' }).click()
  await expect(page.getByText('To pay: £24.00')).toBeVisible()
})

test('Sell takes the difference on an exchange for a dearer ticket', async ({ page, browser, playwright }) => {
  await visit(page, '/console/box-office/sell')
  await page.getByLabel(/^Booking reference, desk code, name or pass/).fill(swapping)
  await page.getByRole('button', { name: 'Find' }).click()
  await payCash(page, '£12.00')

  // Whoever sold a booking does not exchange it themselves: someone else in the office does, at their own till.
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(office) })
  const found = await (await api.get(`/api/box-office/desk/orders?q=${swapping}`)).json()
  expect([200, 409]).toContain((await api.post('/api/payments/sessions', { data: { pointLabel: 'Office till' }, headers: key() })).status())
  await api.dispose()
  const booking = found.orders[0]
  const exchange = { orderId: booking.orderId, reference: swapping, performanceId, lines: [{ lineId: booking.lines[0].id, ...premium }], expectedDifferenceMinor: 300 }
  const officeContext = await browser.newContext(as(office))
  page = await officeContext.newPage()
  await visit(page, `/console/box-office/sell?exchange=${encodeURIComponent(JSON.stringify(exchange))}`)
  await expect(page.getByRole('heading', { name: `Exchange on booking ${swapping}` })).toBeVisible()
  await expect(payButton(page, '£3.00')).toBeEnabled()
  await noViolations(page)
  await payCash(page, '£3.00')

  await page.getByLabel(/^Booking reference, desk code, name or pass/).fill(swapping)
  await page.getByRole('button', { name: 'Find' }).click()
  await expect(page.getByText(premiumName)).toBeVisible()
  await officeContext.close()
})

test('the till in live mode shows each panel as a tab over one basket', async ({ browser }) => {
  // The gallery's sample panel stands in for the bar, so this seller has two panels.
  const context = await browser.newContext(as({ ...seller, grants: [...seller.grants, grant('gallery.sample.view')] }))
  const page = await context.newPage()
  await visit(page, '/live/till')
  await expect(page.getByRole('heading', { level: 1, name: 'Till' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Tickets', exact: true })).toHaveAttribute('aria-selected', 'true') // the first panel shows until another is picked
  await page.getByRole('tab', { name: 'Gallery programmes' }).click()
  await page.getByLabel('Programmes sold').fill('2')
  await page.getByLabel('Programmes sold').blur()
  await expect(payButton(page, '£6.00')).toBeEnabled()
  await expect(page.getByRole('tab', { name: /^Gallery programmes/ })).toContainText('1')
  await noViolations(page)
  // On a phone the till fits the screen: nothing scrolls sideways, however long a performance's name.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('tab', { name: 'Tickets', exact: true }).click()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
  await context.close()
})

/** Presses Undo on the toast with this title. */
async function undoToast(page: Page, title: string) {
  await page.getByRole('region', { name: /Notifications/ }).getByRole('listitem').filter({ hasText: title }).getByRole('button', { name: 'Undo' }).click()
}

/** Holds every seat left for the performance in baskets, as buyers online would, until `release`. */
async function fillTheHouse(page: Page) {
  const rows = (await (await page.request.get('/api/box-office/desk/performances')).json()).performances.find((p: { performanceId: string }) => p.performanceId === performanceId).rows as { bandId: string, ticketTypeId: string, free: number }[]
  const row = rows.find(r => r.bandId === premium.bandId)!
  const held: { orderId: string, token: string }[] = []
  for (let left = row.free; left > 0; left -= 8) {
    const response = await page.request.post('/api/box-office/baskets', { data: { performanceId, lines: [{ bandId: row.bandId, ticketTypeId: premium.ticketTypeId, quantity: Math.min(8, left) }] }, headers: key() })
    expect(response.ok(), await response.text()).toBe(true)
    held.push(await response.json())
  }
  return {
    release: async () => {
      for (const b of held) await page.request.post(`/api/box-office/baskets/${b.orderId}/release`, { data: {}, headers: { ...key(), 'x-basket-token': b.token } })
    },
  }
}

test('the till in live mode collects a reservation, changed to who came, and takes payment', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 }) // a tablet held upright, as at a desk
  await visit(page, '/live/till')
  await page.getByLabel(/^Booking reference, desk code, name or pass/).fill(amending)
  await page.getByRole('button', { name: 'Find' }).click()
  await expect(page.getByText('To pay: £24.00')).toBeVisible()
  // One of them wants the dearer seat, and the other could not come. Each change offers Undo.
  const retypeToPremium = async () => {
    await page.getByRole('combobox', { name: 'Kind of ticket for line 1' }).click()
    await page.getByRole('option', { name: new RegExp(premiumName) }).click()
    await expect(page.getByText('To pay: £27.00')).toBeVisible()
  }
  await retypeToPremium()
  await undoToast(page, `Changed to ${premiumName}`)
  await expect(page.getByText('To pay: £24.00')).toBeVisible()
  await retypeToPremium()
  await page.getByRole('button', { name: `Remove ${typeName}` }).click()
  await expect(page.getByText('To pay: £15.00')).toBeVisible()
  await undoToast(page, `${typeName} removed`)
  await expect(page.getByText('To pay: £27.00')).toBeVisible()
  // Undo puts a ticket back only while its seat is free: with the house full, it says the seat has gone.
  await page.getByRole('button', { name: `Remove ${typeName}` }).click()
  await expect(page.getByText('To pay: £15.00')).toBeVisible()
  const filled = await fillTheHouse(page)
  try {
    await undoToast(page, `${typeName} removed`)
    await expect(page.getByText('The seat has gone, so the ticket could not be put back.', { exact: true })).toBeVisible()
    await expect(page.getByText('To pay: £15.00')).toBeVisible()
  }
  finally {
    await filled.release() // later tests sell seats for this performance
  }
  await expect(payButton(page, '£15.00')).toBeEnabled()
  await noViolations(page)
  await cash(page).click()
  await page.getByRole('button', { name: 'Cash taken' }).click()
  await page.getByRole('button', { name: 'Next customer' }).click()
  await expect(page.getByText('Nothing to pay.')).toBeVisible()
  // Below 900px in live mode the receipt is a sheet, and its bar waits for the next sale's first line.
  await expect(page.getByRole('button', { name: 'Sale (0)' })).toHaveCount(0)
})

test.describe('the box office console', () => {
  test.use(as(office))

  test('Orders, Performances, a set-up, its door list (admitting by name), the sales report and Ticket types open with no accessibility violations', async ({ page }) => {
    await visit(page, '/console/box-office/orders')
    await expect(page.getByRole('heading', { level: 1, name: 'Orders' })).toBeVisible()
    await page.getByRole('searchbox').first().fill(reference)
    await page.getByRole('link', { name: reference, exact: true }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: `Order ${reference}` })).toBeVisible()
    await noViolations(page)
    // The exchange dialogue opens from the order's actions, and shows its options without violations.
    await page.getByRole('button', { name: /More actions/ }).click()
    await page.getByRole('menuitem', { name: 'Exchange tickets' }).click()
    await expect(page.getByRole('dialog', { name: 'Exchange tickets' })).toBeVisible()
    await noViolations(page)
    // Choosing a performance gives each ticket its own choice, starting from what it is now.
    await page.getByLabel(/^New performance/).click()
    await page.getByRole('option').first().click()
    await expect(page.getByRole('group', { name: 'New seats and ticket type for each ticket' })).toBeVisible()
    // Its own performance, with each ticket starting as it is, is nothing to exchange.
    await expect(page.getByRole('alert').filter({ hasText: 'already for that performance, seats and ticket type' })).toBeVisible()
    await noViolations(page)
    await page.keyboard.press('Escape')

    await visit(page, '/console/box-office/performances')
    await expect(page.getByRole('heading', { level: 1, name: 'Ticket set-up' })).toBeVisible()
    // Box office staff who cannot open Productions keep Ticket set-up in the sidebar (UI-45).
    await expect(page.getByRole('navigation', { name: 'Console' }).getByRole('link', { name: 'Ticket set-up', exact: true })).toBeVisible()
    await noViolations(page)

    await visit(page, `/console/box-office/performances/${performanceId}`)
    await expect(page.getByRole('heading', { name: 'When it sells' })).toBeVisible()
    await expect(page.getByText('On sale', { exact: true }).first()).toBeVisible()
    await noViolations(page)
    // Where the night differs from the run is folded away until asked for.
    await page.getByRole('button', { name: 'Show', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Seats to sell' })).toBeVisible()
    await noViolations(page)

    await visit(page, `/console/box-office/performances/${performanceId}/door`)
    await expect(page.getByRole('heading', { level: 1, name: 'Door list' })).toBeVisible()
    await noViolations(page)
    // The reservation was paid for at the desk: its buyer is admitted from the list by name.
    await page.getByRole('button', { name: `Admit one ticket for ${reference}` }).click()
    await expect(page.getByText('1 admitted').first()).toBeVisible()
    await expect(page.getByRole('button', { name: `Admit one ticket for ${reference}` })).toHaveCount(0)

    // The report is drawn the same on the server and in the browser: no hydration mismatch.
    const mismatches: string[] = []
    const listen = (message: ConsoleMessage) => {
      if (/hydrat/i.test(message.text())) mismatches.push(message.text())
    }
    page.on('console', listen)
    await visit(page, '/console/box-office/orders')
    await expect(page.getByRole('link', { name: 'Sales report' })).toHaveAttribute('href', /\/console\/(reports\/box-office\.sales-and-attendance|box-office\/reports\/sales)$/)
    await visit(page, '/console/box-office/reports/sales')
    await expect(page.getByRole('heading', { level: 1, name: 'Sales report' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Download as CSV' })).toBeVisible()
    page.off('console', listen)
    expect(mismatches).toEqual([])
    await noViolations(page)

    await visit(page, '/admin/modules/box-office/ticket-types')
    await expect(page.getByText(typeName)).toBeVisible()
    await noViolations(page)
  })

  test('a retired ticket type folds away under Retired, and Undo brings it back', async ({ page }) => {
    const spare = `Spare ${stamp}`
    expect((await page.request.post('/api/box-office/ticket-types', { data: { name: spare }, headers: key() })).ok()).toBe(true)
    await visit(page, '/admin/modules/box-office/ticket-types')
    await page.getByRole('button', { name: `Actions for ${spare}` }).click()
    await page.getByRole('menuitem', { name: 'Retire' }).click()
    await expect(page.getByRole('button', { name: /^Retired \(\d+\)$/ })).toBeVisible()
    await expect(page.getByText(spare, { exact: true })).toBeHidden()
    await page.locator('button', { hasText: 'Undo' }).click()
    await expect(page.getByText(spare, { exact: true })).toBeVisible()
    // The search finds a type by name.
    await page.getByRole('button', { name: 'Search ticket types' }).click()
    await page.getByRole('searchbox', { name: 'Search ticket types' }).fill(spare)
    await expect(page.getByText(typeName, { exact: true })).toBeHidden()
    await expect(page.getByText(spare, { exact: true })).toBeVisible()
    await noViolations(page)
  })

  test('a ticket preset is made with typed prices, with sections, and made the theatre\'s usual', async ({ page }) => {
    const name = `Preset ${stamp}`
    // The theatre's usual preset is put back after, so shows set up by later tests start as before.
    const usual = (await (await page.request.get('/api/box-office/ticket-presets')).json()).usual as string | null
    await visit(page, '/admin/modules/box-office/ticket-presets')
    // Someone without Admin sees it in the settings window over the console.
    await expect(page.getByRole('heading', { name: 'Ticket presets' }).first()).toBeVisible()
    await page.getByRole('button', { name: 'New preset' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'New preset' })
    await dialog.getByLabel('Name').fill(name)
    await dialog.getByRole('spinbutton', { name: `Price of ${typeName}` }).fill('12')
    await dialog.getByRole('switch', { name: 'Different prices for parts of the house' }).click()
    await dialog.getByRole('textbox', { name: 'Name of section 2' }).fill('Balcony')
    await dialog.getByRole('spinbutton', { name: `Price of ${typeName} in Balcony` }).fill('8')
    await noViolations(page)
    await dialog.getByRole('button', { name: 'Save preset' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText(`Stalls: ${typeName} £12.00; Balcony: ${typeName} £8.00`, { exact: false })).toBeVisible()
    await page.getByRole('button', { name: `Actions for ${name}` }).click()
    await page.getByRole('menuitem', { name: 'Make it the theatre\'s usual' }).click()
    await expect(page.getByText('The theatre\'s usual').first()).toBeVisible()
    await noViolations(page)
    const restored = await page.request.put('/api/core/settings', { data: { changes: [{ key: 'box-office.presets.usual', value: usual }], confirm: true }, headers: key() })
    expect(restored.ok(), await restored.text()).toBe(true)
  })

  test('a promotion is made with a code, limited and retired, and Undo brings it back', async ({ page }) => {
    const code = `SAVE${stamp}`
    await visit(page, '/console/promotions')
    await expect(page.getByRole('heading', { level: 1, name: 'Promotions' })).toBeVisible()
    await page.getByRole('link', { name: 'New promotion' }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: 'New promotion' })).toBeVisible()
    await page.getByLabel('Name', { exact: true }).fill(`Spring ${stamp}`)
    // A character a code cannot hold is named beside the field; a space is left out when it is saved.
    await page.getByRole('textbox', { name: 'Code', exact: true }).fill('half price!')
    await page.getByRole('button', { name: 'Create promotion' }).click()
    await expect(page.getByText('Use only letters, numbers, hyphens and underscores.')).toBeVisible()
    await page.getByRole('textbox', { name: 'Code', exact: true }).fill(`${code.slice(0, 4).toLowerCase()} ${code.slice(4)}`)
    await page.getByRole('spinbutton', { name: 'Percentage off' }).fill('15')
    await page.getByRole('spinbutton', { name: 'Uses in all' }).fill('40')
    await noViolations(page)
    await page.getByRole('button', { name: 'Create promotion' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Promotions' })).toBeVisible()
    await expect(page.getByText(`Spring ${stamp} added.`).first()).toBeVisible()
    const row = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: `Actions for Spring ${stamp}` }) })
    await expect(row.getByText('15% off · on Tickets', { exact: true })).toBeVisible()
    await expect(row.getByText(code, { exact: true })).toBeVisible()
    await expect(row.getByText('0 of 40 used', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: `Actions for Spring ${stamp}` }).click()
    await page.getByRole('menuitem', { name: 'Retire' }).click()
    await expect(page.getByRole('button', { name: /^Retired promotions \(\d+\)$/ })).toBeVisible()
    await expect(page.getByText(`Spring ${stamp}`, { exact: true })).toBeHidden()
    // The newest toast is the retiring's.
    await page.locator('button', { hasText: 'Undo' }).last().click()
    await expect(page.getByText(`Spring ${stamp}`, { exact: true })).toBeVisible()
    await noViolations(page)
  })

  test('a promotion that needs something else in the sale keeps it when it is changed', async ({ page }) => {
    await visit(page, '/console/promotions/new')
    await page.getByLabel('Name', { exact: true }).fill(`Bundle ${stamp}`)
    await page.getByRole('textbox', { name: 'Code', exact: true }).fill(`PAIR${stamp}`)
    await page.getByRole('button', { name: 'Add something it needs' }).click()
    await page.getByRole('spinbutton', { name: 'How many' }).fill('2')
    await noViolations(page)
    await page.getByRole('button', { name: 'Create promotion' }).click()
    const row = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: `Actions for Bundle ${stamp}` }) })
    await expect(row.getByText('10% off · on Tickets · only with 2 × Tickets', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: `Actions for Bundle ${stamp}` }).click()
    await page.getByRole('menuitem', { name: 'Edit' }).click()
    await expect(page.getByRole('spinbutton', { name: 'How many' })).toHaveValue('2')
    await page.getByRole('button', { name: 'Save promotion' }).click()
    await expect(row.getByText('10% off · on Tickets · only with 2 × Tickets', { exact: true })).toBeVisible()
  })

  test('a code promotion starts with a batch of single-use codes, and another batch is made from its page', async ({ page }) => {
    await visit(page, '/console/promotions/new')
    await page.getByLabel('Name', { exact: true }).fill(`Flyers ${stamp}`)
    await page.getByRole('checkbox', { name: 'Also make a batch of single-use codes' }).check()
    await page.getByRole('spinbutton', { name: 'How many codes' }).fill('3')
    await page.getByRole('textbox', { name: 'Starting with' }).fill('flyer')
    await noViolations(page)
    await page.getByRole('button', { name: 'Create promotion' }).click()
    await page.getByRole('button', { name: `Actions for Flyers ${stamp}` }).click()
    await page.getByRole('menuitem', { name: 'Edit' }).click()
    await expect(page.getByText('3 codes starting FLYER')).toBeVisible()
    await expect(page.getByText(/^0 used, 3 left\. Made /)).toBeVisible()
    await page.getByRole('button', { name: 'Make a batch of codes' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('spinbutton', { name: 'How many codes' }).fill('2')
    await noViolations(page)
    await dialog.getByRole('button', { name: 'Make codes' }).click()
    await expect(page.getByText('2 codes', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Download' })).toHaveCount(2)
  })
})

test.describe('cancelling from the order page', () => {
  test.use(as(canceller))

  test('a reservation offers one Cancel reservation, whose dialogue lists each ticket with no accessibility violations', async ({ page }) => {
    await visit(page, '/console/box-office/orders')
    await page.getByRole('searchbox').first().fill(cancelling)
    await page.getByRole('link', { name: cancelling, exact: true }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: `Order ${cancelling}` })).toBeVisible()
    // Alike tickets are one row, and the payments say nothing has been paid yet.
    // The section is named only where the type is sold in more than one, as a preset may have made.
    await expect(page.getByText(new RegExp(`^2 × (Stalls, )?${typeName}$`))).toBeVisible()
    await expect(page.getByText('Nothing paid yet. £24.00 to pay when it is collected.')).toBeVisible()
    await page.getByRole('button', { name: /More actions/ }).click()
    await expect(page.getByRole('menuitem', { name: 'Release reservation' })).toHaveCount(0)
    await page.getByRole('menuitem', { name: 'Cancel reservation' }).click()
    const dialog = page.getByRole('dialog', { name: 'Cancel reservation' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('checkbox', { name: /^Ticket 1, / })).toBeChecked()
    await expect(dialog.getByRole('checkbox', { name: /^Ticket 2, / })).toBeChecked()
    await noViolations(page)
    // Leaving one out cancels the other alone.
    await dialog.getByRole('checkbox', { name: /^Ticket 2, / }).click()
    await dialog.getByRole('button', { name: 'Cancel reservation' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Reservation cancelled').first()).toBeVisible()
    await expect(page.getByText('1 ticket cancelled', { exact: false })).toBeVisible()
    await noViolations(page)
  })
})

test.describe('complimentary tickets', () => {
  // Box office keeps its own Complimentary ticket type, so nothing has to be added first.
  test('a producer asks for tickets and an approver approves and sends them, with no accessibility violations', async ({ browser }) => {
    const askingContext = await browser.newContext(as(producer))
    const asking = await askingContext.newPage()
    await visit(asking, '/console/box-office/comps')
    await expect(asking.getByRole('heading', { level: 1, name: 'Complimentary tickets' })).toBeVisible()
    await noViolations(asking)
    // The form is behind the page's one button, in a dialog.
    await asking.getByRole('button', { name: 'Ask for complimentary tickets' }).first().click()
    const form = asking.getByRole('dialog', { name: 'Ask for complimentary tickets' })
    await form.getByLabel(/^Performance/).click()
    await asking.getByRole('option', { name: /The Desk Show/ }).first().click()
    await form.getByLabel(/^Why/).click()
    await asking.getByRole('option', { name: 'Press' }).click()
    await form.getByLabel('Their name').fill('Rita Reviewer')
    await form.getByLabel('Their email address').fill(`rita.${stamp}@example.org`)
    await noViolations(asking)
    await form.getByRole('button', { name: 'Send request' }).click()
    await expect(form).toBeHidden()
    await expect(asking.getByText('Request sent').first()).toBeVisible()
    await expect(asking.getByText('1 ticket for Rita Reviewer').first()).toBeVisible()
    await askingContext.close()

    const decidingContext = await browser.newContext(as(approver))
    const deciding = await decidingContext.newPage()
    await visit(deciding, '/console/box-office/comps')
    // The request waits under its performance, beside how much of that performance's limit is given.
    const night = deciding.getByRole('region', { name: /^The Desk Show, / }).filter({ hasText: 'Rita Reviewer' })
    await expect(night.getByText(/ given$/).first()).toBeVisible()
    await expect(night.getByText(/asked for/).first()).toBeVisible()
    await noViolations(deciding)
    await night.getByRole('button', { name: 'Approve and send' }).first().click()
    // The approver is told who was sent what, and finds it given under the same performance.
    await expect(deciding.getByText('Sent 1 complimentary ticket to Rita Reviewer').first()).toBeVisible()
    await expect(night.getByText(/approved by /).first()).toBeVisible()
    await expect(night.getByRole('button', { name: 'Approve and send' })).toHaveCount(0)
    await noViolations(deciding)
    await decidingContext.close()
  })

  test('tickets made free on a booking at the desk show under their performance, with the booking', async ({ browser, playwright }) => {
    const base = { baseURL: 'http://localhost:8788' }
    const settings = await playwright.request.newContext({ ...base, ...as(owner) })
    const needsApproval = (value: boolean) => settings.put('/api/core/settings', { data: { changes: [{ key: 'box-office.comps.needs-approval', value }], confirm: true } })
    const buyer = await playwright.request.newContext({ ...base, extraHTTPHeaders: {} })
    const basket = await post(buyer, '/api/box-office/baskets', { performanceId, lines: [{ ...premium, quantity: 1 }] })
    const reserved = await post(buyer, `/api/box-office/baskets/${basket.orderId}/reserve`, { expectedTotalMinor: basket.totalMinor, email: `desk.comp.${stamp}@example.org`, name: 'Desk Comp' }, { 'x-basket-token': basket.token })
    await buyer.dispose()
    const desk = await playwright.request.newContext({ ...base, ...as(deskComper) })
    const reasons = (await (await desk.get('/api/core/vocabularies/box-office.comp-reason/terms')).json()).terms as { id: string, label: string }[]
    const lineIds = (await (await desk.get(`/api/box-office/desk/orders?q=${reserved.reference}`)).json()).orders[0].lines.map((l: { id: string }) => l.id)
    // The till makes a ticket free only where comps need no approval; the setting goes back after.
    expect((await needsApproval(false)).ok()).toBe(true)
    try {
      await post(desk, `/api/box-office/orders/${reserved.orderId}/comp-lines`, { lineIds, reasonTermId: reasons.find(r => r.label === 'Cast')!.id })
    }
    finally {
      expect((await needsApproval(true)).ok()).toBe(true)
      await settings.dispose()
      await desk.dispose()
    }

    // Whoever sees the show's figures finds it, though they neither gave nor decided it. The screen itself needs comp.request.
    const context = await browser.newContext(as(figures))
    const page = await context.newPage()
    await visit(page, '/console/box-office/comps')
    const night = page.getByRole('region', { name: /^The Desk Show, / }).filter({ hasText: `on booking ${reserved.reference}` })
    await expect(night.getByText('1 ticket for Desk Comp')).toBeVisible()
    await noViolations(page)
    await context.close()
  })
})

test.describe('setting up passes', () => {
  test.use(as(manager))

  test('a pass is made and changed on a page of its own, not in a window', async ({ page }) => {
    const name = `Page pass ${stamp}`
    await visit(page, '/console/box-office/passes')
    await page.getByRole('link', { name: 'New pass' }).click()
    await expect(page).toHaveURL(/\/console\/box-office\/passes\/new$/)
    await expect(page.getByRole('heading', { level: 1, name: 'New pass' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // A long form says at the top what needs putting right, as well as beside each field.
    await page.getByRole('button', { name: 'Create pass' }).click()
    await expect(page.getByRole('alert').filter({ hasText: /^Please check/ })).toBeVisible()
    const what = page.getByRole('region', { name: 'What it covers' })
    const prices = page.getByRole('region', { name: 'Prices' })
    await what.getByLabel('Name', { exact: true }).fill(name)
    // The form checks the name a moment after typing; a menu opened before that finishes is closed by it.
    await expect(what.getByText('This is needed.')).toHaveCount(0)
    await what.getByRole('button', { name: 'Shows' }).click()
    await page.getByRole('option', { name: 'The Desk Show' }).first().click()
    await page.keyboard.press('Escape')
    await prices.getByLabel('Name', { exact: true }).fill('Adult')
    await prices.getByLabel('Price', { exact: true }).fill('25')
    for (const group of ['What it covers', 'Prices', 'Using it', 'Selling it']) await expect(page.getByRole('heading', { name: group })).toBeVisible()
    await noViolations(page)
    await page.getByRole('button', { name: 'Create pass' }).click()

    // Saving goes back to the list, where Edit opens the pass's own page.
    await expect(page).toHaveURL(/\/console\/box-office\/passes$/)
    await expect(page.getByText(name, { exact: true })).toBeVisible()
    await page.getByRole('button', { name: `Actions for ${name}` }).click()
    await page.getByRole('menuitem', { name: 'Edit' }).click()
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    await expect(prices.getByLabel('Name', { exact: true })).toHaveValue('Adult')
    await noViolations(page)
  })
})
