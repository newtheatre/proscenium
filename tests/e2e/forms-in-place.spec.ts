// Forms built in place (docs/specs/form-builder/17-changes-2026-12-10.md): a form started from a
// record's page opens in the builder's layer over that page, is published there with its terms for
// the place, and the page shows it open once the layer closes, without the address ever changing.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const author = { kind: 'person', accountId: 'acc_formsinplace', name: 'Ada Author', assurance: 'strong', reassertedAt: Date.now(), grants: ['forms.form.create', 'forms.form.edit', 'forms.form.publish', 'gallery.sample.view', 'gallery.sample.manage'].map(grant) }
const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
test.use({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(author) }, viewport: { width: 1440, height: 900 } })

test.beforeAll(async ({ playwright, baseURL }) => {
  // A form is checked against today in the theatre's time zone.
  const owner = { kind: 'person', accountId: 'acc_formsowner', name: 'Forms Owner', assurance: 'strong', reassertedAt: Date.now(), grants: [grant('core.settings.manage')] }
  const api = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'x-test-actor': JSON.stringify(owner) } })
  expect((await api.put('/api/core/settings', { data: { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }], confirm: true } })).ok()).toBe(true)
  await api.dispose()
})

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
async function axe(page: Page) {
  // A colour or a closing menu still in motion is not what the page settles to.
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => null))))
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}
const saved = (page: Page) => expect(page.locator('[aria-live=polite]').filter({ hasText: /^\s*Saved\s*$/ })).toBeVisible()
async function start(page: Page, title: string) {
  await page.getByRole('button', { name: 'Start a new form' }).click()
  const dialog = page.getByRole('dialog', { name: 'Start a new form' })
  await dialog.getByRole('combobox', { name: 'Start from' }).click()
  await page.getByRole('option', { name: 'A blank form' }).click()
  await dialog.getByRole('textbox', { name: /^Title/ }).fill(title)
  await dialog.getByRole('button', { name: 'Create form' }).click()
  return page.getByRole('dialog', { name: title })
}

test('a form is started, built and published over the page that needs it', async ({ page }) => {
  const title = `Show feedback ${run}`
  const record = `/console/gallery/productions/prod-place-${run}?tab=forms`
  await visit(page, record)
  const address = page.url()

  // ---- the builder opens over the page at once ----
  const layer = await start(page, title)
  await expect(layer.getByRole('heading', { name: title })).toBeVisible()
  await expect(layer.getByText('Used for Feedback on', { exact: true })).toBeVisible()
  await expect(layer.getByRole('link', { name: 'Build' })).toHaveCount(0)
  expect(page.url()).toBe(address)
  await layer.getByRole('button', { name: 'Add a question', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Short text', exact: true }).click()
  await layer.getByLabel('Question', { exact: true }).fill('What stood out?')
  await saved(page)
  await axe(page)

  // ---- the first publish asks how it is offered here, and says it is open ----
  await layer.getByRole('button', { name: 'Publish', exact: true }).click()
  const publish = page.getByRole('dialog', { name: 'Publish version 1' })
  await expect(publish.getByRole('heading', { name: 'Who can answer, and when' })).toBeVisible()
  await expect(publish.getByRole('combobox', { name: 'Who can answer' })).toHaveText(/Only people signed in/)
  await publish.getByRole('switch', { name: 'One response each' }).click()
  await axe(page)
  await publish.getByRole('button', { name: 'Publish version 1' }).click()
  await expect(layer.getByText('It is open now for Feedback on.')).toBeVisible()

  // ---- closed, the page behind shows it open, focus is back on its row, and the address never changed ----
  await layer.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(layer).toHaveCount(0)
  const attached = page.getByRole('list', { name: 'Forms attached here' })
  await expect(attached.getByText(title)).toBeVisible()
  await expect(attached.getByText('Open', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: `Change how ${title} is offered here` })).toBeFocused()
  expect(page.url()).toBe(address)

  // The terms chosen when publishing were kept for the place.
  await page.getByRole('button', { name: `Change how ${title} is offered here` }).click()
  await expect(page.getByRole('dialog', { name: 'Attach this form' }).getByRole('switch', { name: 'One response each' })).toBeChecked()
})

test('a draft is picked up again in the layer, and Escape never loses the last change', async ({ page }) => {
  const title = `Crew questions ${run}`
  const record = `/console/gallery/productions/prod-draft-${run}?tab=forms`
  await visit(page, record)
  const address = page.url()
  const layer = await start(page, title)
  await layer.getByRole('button', { name: 'Add a question', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Short text', exact: true }).click()
  const question = layer.getByLabel('Question', { exact: true })

  // Escape in a field being typed in leaves the layer open; anywhere else it saves and closes.
  await question.fill('Which nights can you do?')
  await question.press('Escape')
  await expect(layer).toBeVisible()
  await layer.getByRole('region', { name: `Building ${title}` }).focus()
  await page.keyboard.press('Escape')
  await expect(layer).toHaveCount(0)
  const attached = page.getByRole('list', { name: 'Forms attached here' })
  await expect(attached.getByText('Draft', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: `Continue building ${title}` })).toBeFocused()

  // Continue building opens the same draft, with the last change in it.
  await page.getByRole('button', { name: `Continue building ${title}` }).click()
  const again = page.getByRole('dialog', { name: title })
  await again.getByRole('button', { name: /^Short text.*Which nights can you do\?/ }).click()
  await expect(again.getByLabel('Question', { exact: true })).toHaveValue('Which nights can you do?')
  expect(page.url()).toBe(address)
})
