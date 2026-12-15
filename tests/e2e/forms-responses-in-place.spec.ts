// Responses read in place (docs/specs/form-builder/17-changes-2026-12-10.md): a form's responses open
// in a layer over the record's page where the form is used, that place's first with every place's a
// tab away, one response opens beside the table, and closing returns focus to the row's control
// without the address ever changing. On a phone too.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const reader = { kind: 'person', accountId: 'acc_formsreadinplace', name: 'Ria Reader', assurance: 'strong', reassertedAt: Date.now(), grants: ['forms.form.create', 'forms.form.edit', 'forms.form.publish', 'forms.response.read', 'forms.response.export', 'gallery.sample.view', 'gallery.sample.manage'].map(grant) }
const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const title = `After the show ${run}`
const here = `prod-read-${run}`
const there = `prod-elsewhere-${run}`
test.use({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(reader) }, viewport: { width: 1440, height: 900 } })

const key = () => ({ 'idempotency-key': crypto.randomUUID() })
const responseId = () => `fres_${Array.from({ length: 26 }, () => 'abcdefghijklmnopqrstuvwxyz234567'[Math.floor(Math.random() * 32)]).join('')}`
async function ok(api: APIRequestContext, method: 'post' | 'put' | 'patch' | 'get', url: string, data?: object) {
  const response = await api[method](url, { data, headers: method === 'post' ? key() : {} })
  expect(response.ok(), `${url}: ${await response.text()}`).toBe(true)
  return await response.json()
}

test.beforeAll(async ({ playwright, baseURL }) => {
  // A form is checked against today in the theatre's time zone.
  const owner = { kind: 'person', accountId: 'acc_formsowner', name: 'Forms Owner', assurance: 'strong', reassertedAt: Date.now(), grants: [grant('core.settings.manage')] }
  const settings = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'x-test-actor': JSON.stringify(owner) } })
  await ok(settings, 'put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }], confirm: true })
  await settings.dispose()

  // A published form in two places, taking answers from anybody: two at this show, one at another.
  const api = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'x-test-actor': JSON.stringify(reader) } })
  const { formId } = await ok(api, 'post', '/api/forms/forms', { title, place: { slot: 'gallery.show-feedback', subject: here } })
  await ok(api, 'patch', `/api/forms/forms/${formId}`, { retentionDays: 365 })
  const { draft, form } = await ok(api, 'get', `/api/forms/forms/${formId}`)
  const definition = { format: 1, pages: [{ id: 'page-1', title: 'Your evening', items: [{ kind: 'question', id: 'liked', key: 'liked', type: 'text.short', label: 'What stood out?', dataClass: 'internal', required: true }] }] }
  const saved = await ok(api, 'put', `/api/forms/forms/${formId}/draft`, { definition, editRevision: draft.editRevision })
  await ok(api, 'post', `/api/forms/forms/${formId}/publish`, { editRevision: saved.editRevision })
  const terms = { audience: 'anyone', opensAt: null, closesAt: null, responseCap: null, onePerPerson: false, status: 'active' }
  const places: Record<string, string> = {}
  for (const subject of [here, there]) places[subject] = (await ok(api, 'put', `/api/forms/slots/gallery.show-feedback/${subject}/${formId}`, terms)).placementId
  await api.dispose()
  const guest = await playwright.request.newContext({ baseURL })
  for (const [subject, answer, who] of [[here, 'The lighting', 'ann'], [here, 'The second act', 'bo'], [there, 'The band', 'cy']] as const)
    await ok(guest, 'post', `/api/forms/open/${form.slug}/responses?place=${places[subject]}`, { responseId: responseId(), answers: { liked: answer, respondent: `${who}.${run}@example.org` } })
  await guest.dispose()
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

test('a form\'s responses are read over the page where it is used, this place\'s first', async ({ page }) => {
  await visit(page, `/console/gallery/productions/${here}?tab=forms`)
  const address = page.url()
  const opener = page.getByRole('button', { name: `${title}: 2 responses so far` })
  await expect(opener).toHaveText('2 responses so far')
  await opener.click()

  const layer = page.getByRole('dialog', { name: `Responses to ${title}` })
  await expect(layer.getByText('2 responses', { exact: true })).toBeVisible()
  await expect(layer.getByRole('cell', { name: 'The lighting' })).toBeVisible()
  await expect(layer.getByRole('cell', { name: 'The band' })).toHaveCount(0)
  await axe(page)

  // Every place's responses are a tab away.
  await layer.getByRole('tab', { name: 'Everywhere' }).click()
  await expect(layer.getByText('3 responses', { exact: true })).toBeVisible()
  await expect(layer.getByRole('cell', { name: 'The band' })).toBeVisible()
  await layer.getByRole('tab', { name: 'Here', exact: true }).click()
  await expect(layer.getByText('2 responses', { exact: true })).toBeVisible()

  // One response opens beside the table; Escape shuts it first, then the layer.
  await layer.getByRole('button', { name: /^Open response / }).first().click()
  const one = page.getByRole('dialog', { name: /^Response / })
  await expect(one.getByText('What stood out?')).toBeVisible()
  await axe(page)
  await page.keyboard.press('Escape')
  await expect(one).toHaveCount(0)
  await expect(layer).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(layer).toHaveCount(0)
  await expect(opener).toBeFocused()
  expect(page.url()).toBe(address)
})

test('the layer works on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await visit(page, `/console/gallery/productions/${here}?tab=forms`)
  await page.getByRole('button', { name: `${title}: 2 responses so far` }).click()
  const layer = page.getByRole('dialog', { name: `Responses to ${title}` })
  // On a phone each response is a row of the list, which opens it.
  await layer.getByRole('listitem').first().getByRole('button').click()
  await expect(page.getByRole('dialog', { name: /^Response / }).getByText('What stood out?')).toBeVisible()
  await axe(page)
  await page.keyboard.press('Escape')
  await layer.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(layer).toHaveCount(0)
})
