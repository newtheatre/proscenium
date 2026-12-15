// Forms are checked by their schema, never by the browser (docs/kit/interface.md, "Checking a form"):
// a bad value shows a plain message beside its field, no browser bubble appears, nothing is sent, and
// what the server refuses lands beside the field too.
import { test, expect, type Page } from '@playwright/test'

const grant = (ability: string) => ({ ability, via: 'test' })
const editor = { kind: 'person', accountId: 'acc_formeditor', name: 'Fern Editor', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.production.view', 'core.production.create', 'core.production.edit'].map(grant) }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })

let productionId = ''
test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(editor) })
  const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  productionId = (await (await api.post('/api/core/productions', { data: { title: `The Checked Play ${RUN}`, kind: 'own' } })).json()).id
  await api.dispose()
})
test.use(as(editor))

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}

test('a booking link that is not a web address is explained beside the field, not by the browser', async ({ page }) => {
  await visit(page, `/console/programme/productions/${productionId}?tab=details`)
  const saves: string[] = []
  page.on('request', (r) => { if (r.method() === 'PATCH') saves.push(r.url()) })
  // Every form leaves checking to its schema.
  expect(await page.locator('form:not([novalidate])').count()).toBe(0)

  // The link is asked for once the production is booked on another website, and is then needed.
  await page.getByRole('checkbox', { name: 'Booked elsewhere' }).check()
  const link = page.getByRole('textbox', { name: /^Booking link/ })
  await page.getByRole('button', { name: 'Save production' }).click()
  await expect(page.getByText('This is needed.')).toBeVisible()
  expect(saves).toEqual([])

  await link.fill('not a link')
  await page.getByRole('button', { name: 'Save production' }).click()
  await expect(page.getByText('Enter a web address, such as https://example.org.')).toBeVisible()
  await expect(link).toHaveAttribute('aria-invalid', 'true')
  expect(saves).toEqual([])

  await link.fill('http://tickets.example.org')
  await link.blur()
  await expect(page.getByText('Start it with https://')).toBeVisible()

  // A title left empty says it is needed, rather than the button going grey.
  await link.fill('https://tickets.example.org/checked')
  await page.getByRole('textbox', { name: /^Title/ }).fill('')
  await page.getByRole('button', { name: 'Save production' }).click()
  await expect(page.getByText('This is needed.')).toBeVisible()
  expect(saves).toEqual([])

  await page.getByRole('textbox', { name: /^Title/ }).fill('The Checked Play')
  await page.getByRole('button', { name: 'Save production' }).click()
  await expect(page.getByText('Production saved', { exact: true })).toBeVisible()
})

test('the server says the same thing in the same words', async ({ request }) => {
  const response = await request.patch(`/api/core/productions/${productionId}`, { data: { externalBookingUrl: 'not a link' } })
  expect(response.status()).toBe(422)
  expect((await response.json()).fields.externalBookingUrl).toBe('Enter a web address, such as https://example.org.')
})

// Foundations review 4.2: an error left until the field lost focus went on the first press of Save,
// moving the button from under the pointer, so that press did nothing.
test('a field\'s error goes as it is put right, so the first press of Save counts', async ({ page }) => {
  await visit(page, `/console/programme/productions/${productionId}?tab=details`)
  const title = page.getByRole('textbox', { name: /^Title/ })
  await title.fill('')
  await page.getByRole('button', { name: 'Save production' }).click()
  await expect(page.getByText('This is needed.')).toBeVisible()
  await title.fill('The Checked Play')
  await expect(title).toBeFocused()
  await expect(page.getByText('This is needed.')).toBeHidden()
  await page.getByRole('button', { name: 'Save production' }).click()
  await expect(page.getByText('Production saved', { exact: true })).toBeVisible()
})

test('a form built from fields clears a field\'s error as it is put right', async ({ page }) => {
  await visit(page, '/console/programme/productions')
  await page.getByRole('button', { name: 'New production' }).click()
  const panel = page.getByRole('dialog', { name: 'New production' })
  await panel.getByRole('button', { name: 'Create production' }).click()
  await expect(panel.getByText('This is needed.')).toBeVisible()
  const title = panel.getByRole('textbox', { name: /^Title/ })
  await title.fill(`The Mended Play ${Date.now().toString(36)}`)
  await expect(title).toBeFocused()
  await expect(panel.getByText('This is needed.')).toBeHidden()
})

test('a form being saved locks its fields until the answer comes (interface review 3.4)', async ({ page }) => {
  await visit(page, `/console/programme/productions/${productionId}?tab=details`)
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route(url => url.pathname === `/api/core/productions/${productionId}`, async (route) => {
    if (route.request().method() !== 'PATCH') return route.continue()
    await held
    await route.continue()
  })
  const title = page.getByRole('textbox', { name: /^Title/ })
  await title.fill('The Locked Play')
  await page.getByRole('button', { name: 'Save production' }).click()
  await expect(title).toBeDisabled()
  release()
  await expect(page.getByText('Production saved', { exact: true })).toBeVisible()
  await expect(title).toBeEnabled()
})
