// The Forms list filed by area (docs/specs/form-builder/17-changes-2026-12-10.md): stand-alone forms
// first, a form made for a place under its area's tab saying what it is for with a link to that page,
// a search that finds forms in every area, All for the whole register, and the tab kept in the address.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const author = { kind: 'person', accountId: 'acc_formsareas', name: 'Ada Author', assurance: 'strong', reassertedAt: Date.now(), grants: ['forms.form.create', 'forms.form.edit', 'forms.form.publish', 'gallery.sample.view', 'gallery.sample.manage'].map(grant) }
test.use({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(author) }, viewport: { width: 1440, height: 900 } })

// Other browser tests share the database, so this one's forms carry a name of their own.
const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const show = `prod-areas-${run}`
const survey = `Audience survey ${run}`
const feedback = `Feedback on the show ${run}`
let feedbackId = ''

test.beforeAll(async ({ playwright, baseURL }) => {
  const api = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'x-test-actor': JSON.stringify(author) } })
  const make = async (data: Record<string, unknown>) => {
    const made = await api.post('/api/forms/forms', { data, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(made.ok(), await made.text()).toBe(true)
    return (await made.json() as { formId: string }).formId
  }
  // Enough forms that the list offers its search.
  for (const title of [survey, `Workshop sign-up ${run}`, `Bar feedback ${run}`, `Volunteer form ${run}`, `Open day ${run}`]) await make({ title })
  feedbackId = await make({ title: feedback, place: { slot: 'gallery.show-feedback', subject: show } })
  await api.dispose()
})

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
async function axe(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => null))))
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

test('the Forms list opens on stand-alone forms and files the rest by area', async ({ page }) => {
  await visit(page, '/console/forms')
  const tabs = page.getByRole('tablist')
  await expect(tabs.getByRole('tab', { name: /^Stand-alone/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('link', { name: new RegExp(`^${survey}`) })).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(`^${feedback}`) })).toHaveCount(0)
  await axe(page)

  // ---- the area's tab: what the form is for, linking to that page; kept in the address ----
  await tabs.getByRole('tab', { name: /^Gallery/ }).click()
  await expect(page).toHaveURL(/[?&]area=gallery/)
  await expect(page.getByRole('link', { name: new RegExp(`^${feedback}`) })).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(`^${survey}`) })).toHaveCount(0)
  const uses = page.getByRole('list', { name: `What ${feedback} is for` })
  await expect(uses.getByRole('link', { name: 'Used for Feedback on' })).toHaveAttribute('href', `/console/gallery/productions/${show}?tab=forms`)
  await axe(page)
  await page.reload()
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
  await expect(tabs.getByRole('tab', { name: /^Gallery/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('link', { name: new RegExp(`^${feedback}`) })).toBeVisible()

  // ---- a search finds forms in every area, whatever tab is open, and says where each lives ----
  await page.getByRole('button', { name: 'Search forms' }).click()
  await page.getByRole('searchbox', { name: 'Search forms' }).fill(run)
  await expect(page.getByRole('region', { name: 'Forms' }).getByText('6 forms match, from every area')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Stand-alone' }).getByRole('link', { name: new RegExp(`^${survey}`) })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Gallery' }).getByRole('link', { name: new RegExp(`^${feedback}`) })).toBeVisible()
  await axe(page)
  await page.getByRole('searchbox', { name: 'Search forms' }).press('Escape')

  // ---- All: the whole register ----
  await tabs.getByRole('tab', { name: /^All/ }).click()
  await expect(page).toHaveURL(/[?&]area=all/)
  await expect(page.getByRole('link', { name: new RegExp(`^${survey}`) })).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(`^${feedback}`) })).toBeVisible()
})

test('the builder links what a form is for to that page', async ({ page }) => {
  await visit(page, `/console/forms/${feedbackId}`)
  await expect(page.getByRole('heading', { name: feedback })).toBeVisible()
  await page.getByRole('link', { name: 'Used for Feedback on' }).click()
  await expect(page).toHaveURL(new RegExp(`/console/gallery/productions/${show}\\?tab=forms`))
})
