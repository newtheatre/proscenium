// The record page and the home page (UI-12, UI-16) in a real browser, against the gallery build.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const person = (name: string, grants: ReturnType<typeof grant>[]) => ({ kind: 'person', accountId: `acc_${name.toLowerCase().replace(/\W/g, '')}`, name, grants })
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
const noViolations = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(v => v.id)).toEqual([])

test.describe('someone who may view the gallery', () => {
  test.use(as(person('Rita Record', [grant('gallery.sample.view')])))

  test('console home is a queue: the urgent card first, a zero-count card absent', async ({ page }) => {
    await visit(page, '/console')
    // One list, most urgent first, with how much is waiting beside its heading (UI-43).
    const waiting = page.getByRole('region', { name: /^Waiting for you/ })
    await expect(waiting.getByRole('heading', { level: 2 })).toContainText('Waiting for you')
    await expect(waiting.getByRole('list').first().locator('> li').first()).toContainText('Overdue')
    const text = await page.getByRole('main').innerText()
    expect(text.indexOf('Overdue')).toBeGreaterThan(-1)
    expect(text.indexOf('Overdue')).toBeLessThan(text.indexOf('Good to know'))
    expect(text).toContain('3 sample drafts are waiting.')
    expect(text).not.toContain('never shows')
    expect(text).not.toContain('Needs doing')
    // What needs the person comes before the quick actions and the figures.
    expect(text.indexOf('Good to know')).toBeLessThan(text.indexOf('New sample booking'))
    expect(text.indexOf('New sample booking')).toBeLessThan(text.indexOf('Drafts written'))
    const tile = page.getByRole('region', { name: 'Drafts written' })
    await expect(tile).toContainText('13')
    await expect(tile).toContainText('10 sent')
    await expect(tile.getByRole('figure', { name: 'Drafts written' })).toBeVisible()
    expect(text).not.toContain('Never shown') // a figure that fails is left out
    expect(text).not.toContain('Nothing is waiting for you')
    await noViolations(page)
  })

  test('a home card names the three soonest, each a link, and the way to its page', async ({ page }) => {
    await visit(page, '/console')
    const card = page.getByRole('listitem').filter({ hasText: '3 sample drafts are waiting.' })
    await expect(card.getByRole('link', { name: /Hamlet/ })).toHaveAttribute('href', '/console/gallery/drafts?draft=d0')
    await expect(card.getByRole('link', { name: /Twelfth Night/ })).toBeVisible()
    await expect(card.getByText('Woyzeck')).toHaveCount(0)
    await expect(card.getByRole('link', { name: 'Review drafts' })).toHaveAttribute('href', '/console/gallery/drafts')
  })

  test('a console home that cannot be read says so and offers Try again, never "nothing is waiting"', async ({ page }) => {
    await visit(page, '/console/gallery/productions/prod-1')
    await page.route('**/api/core/home**', route => route.abort())
    await page.locator('a[href="/console"]').first().click()
    const failed = page.getByRole('alert').filter({ has: page.getByRole('button', { name: 'Try again' }) })
    await expect(failed).toBeVisible()
    await expect(page.getByText('Nothing is waiting for you')).toHaveCount(0)
    await page.unroute('**/api/core/home**')
    await failed.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByText('3 sample drafts are waiting.')).toBeVisible()
  })

  test('the record page has a status with a word, one primary action, a summary strip and tabs', async ({ page }) => {
    await visit(page, '/console/gallery/productions/prod-1')
    await expect(page.getByRole('heading', { level: 1, name: 'Hamlet' })).toBeVisible()
    await expect(page.getByText('On sale')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Open the form' })).toBeVisible()
    await expect(page.getByText('Seats sold')).toBeVisible()
    await expect(page.getByText('Overview of prod-1.')).toBeVisible()
    await expect(page.getByText('Seats held')).toBeVisible() // another module's fact, in the strip
    await expect(page.getByRole('complementary', { name: 'About this record' }).getByText('A poster is set')).toBeVisible()
    await page.getByRole('tab', { name: 'Details' }).click()
    await expect(page.getByText('Details of prod-1.')).toBeVisible()
    await expect(page.getByText('Seats sold')).toBeVisible() // the summary stays as tabs change
    await page.getByRole('tab', { name: /Tickets/ }).click()
    await expect(page.getByTestId('gallery-tickets-tab')).toContainText('prod-1')
    await noViolations(page)
  })

  test('a notice that says nothing leaves no band, and a primary action that is working says so', async ({ page }) => {
    await visit(page, '/console/gallery/productions/prod-1')
    await expect(page.locator('[data-slot="record-notice"]')).toBeHidden()
    await visit(page, '/console/gallery/productions/prod-busy')
    await expect(page.locator('[data-slot="record-notice"]')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled()
  })

  test('a record still being read keeps its frame, title and trail, with a skeleton for the rest', async ({ page }) => {
    await visit(page, '/console/gallery/productions/prod-loading')
    await expect(page.getByRole('heading', { level: 1, name: 'Hamlet' })).toBeVisible()
    await expect(page.getByRole('main').getByRole('status').filter({ hasText: 'Loading' })).toBeAttached()
    await expect(page.getByRole('tablist')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Open the form' })).toHaveCount(0)
    await expect(page.getByText('On sale')).toHaveCount(0)
    await noViolations(page)
  })

  test('a state picks its colour, and a summary fact that needs someone is marked', async ({ page }) => {
    await visit(page, '/console/gallery/productions/prod-1')
    await expect(page.getByText('On sale', { exact: true }).locator('xpath=ancestor-or-self::*[contains(@class, "success")][1]')).toBeAttached()
    await expect(page.locator('dd.text-warning', { hasText: '3' })).toBeVisible()
  })

  test('the history panel says when the person may not see it', async ({ page }) => {
    await visit(page, '/console/gallery/productions/prod-1')
    await page.getByRole('button', { name: 'History', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('not available to you')
  })
})

test.describe('someone with the history ability', () => {
  test.use(as(person('Hana History', [grant('gallery.sample.view'), grant('core.history.view')])))

  test('sees the history panel, empty when nothing has changed', async ({ page }) => {
    await visit(page, '/console/gallery/productions/prod-9')
    await page.getByRole('button', { name: 'History', exact: true }).click()
    await expect(page.getByText('Nothing has changed yet')).toBeVisible()
  })

  test('a history that fails to load says so and offers Try again', async ({ page }) => {
    await visit(page, '/console/gallery/productions/prod-9')
    await page.route('**/api/core/history**', route => route.abort())
    await page.getByRole('button', { name: 'History', exact: true }).click()
    const failed = page.getByRole('alert').filter({ hasText: 'The history could not be loaded' })
    await expect(failed).toBeVisible()
    await page.unroute('**/api/core/history**')
    await failed.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByText('Nothing has changed yet')).toBeVisible()
  })
})

test.describe('someone with nothing waiting', () => {
  test.use(as(person('Nadia Nothing', [grant('core.production.create')])))

  test('the console home has no empty panel when there are quick actions', async ({ page }) => {
    await visit(page, '/console')
    await expect(page.getByRole('link', { name: 'New production' })).toBeVisible()
    await expect(page.getByText('Nothing is waiting for you')).toHaveCount(0)
    await expect(page.getByText('Overdue')).toHaveCount(0)
    await noViolations(page)
  })
})
