// A quiz step's form in Training's step editor (docs/specs/form-builder/17-changes-2026-12-10.md):
// "Create a quiz" opens the new quiz in forms' builder over the step editor, "Edit the form" opens it
// again, and closing the builder returns to the step with its form chosen and focus on Edit the form.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const manager = { kind: 'person', accountId: `acc_trainingforms_${stamp}`, name: 'Quinn Quizmaker', assurance: 'strong', reassertedAt: stamp, grants: ['core.settings.manage', 'core.modules.manage', 'training.course.manage', 'training.course.view', 'forms.form.create', 'forms.form.edit', 'forms.form.publish'].map(grant) }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const course = `Rigging ${stamp}`
let courseId = ''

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

test.use({ extraHTTPHeaders: as(manager), viewport: { width: 1440, height: 900 } })

test.beforeAll(async ({ playwright, baseURL }) => {
  const api = await playwright.request.newContext({ baseURL, extraHTTPHeaders: as(manager) })
  for (const [url, data] of [['/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }], confirm: true }], ['/api/core/modules/training', { on: true }]] as const) {
    const response = await api.put(url, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.ok(), `${url}: ${await response.text()}`).toBe(true)
  }
  const made = await api.post('/api/training/courses', { data: { title: course, expires: false }, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(made.ok(), await made.text()).toBe(true)
  courseId = (await made.json()).courseId
  await api.dispose()
})

test('a quiz is created and edited in the builder over the step editor', async ({ page }) => {
  await visit(page, `/console/training/courses/${courseId}/steps`)
  const address = page.url()
  await page.getByRole('button', { name: 'Add a step' }).click()
  const step = page.getByRole('dialog', { name: 'Add a step' })
  await step.getByRole('combobox', { name: 'Kind' }).click()
  await page.getByRole('option', { name: 'Online quiz' }).click()
  await step.getByLabel('Title').fill('Knots and loads')

  // A new quiz opens in the builder at once, over the step editor.
  await step.getByRole('button', { name: 'Create a quiz' }).click()
  const quiz = `${course} quiz`
  const layer = page.getByRole('dialog', { name: quiz })
  await expect(layer.getByText('Used for Quiz on this course: ' + course)).toBeVisible()
  await axe(page)
  await layer.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(layer).toHaveCount(0)

  // Back in the step, its form is chosen and Edit the form has focus; it opens the builder again.
  const edit = step.getByRole('button', { name: 'Edit the form' })
  await expect(edit).toBeFocused()
  await expect(step.getByRole('combobox', { name: /^Quiz/ })).toHaveText(quiz)
  await edit.click()
  await expect(page.getByRole('dialog', { name: quiz })).toBeVisible()
  await page.getByRole('dialog', { name: quiz }).getByRole('button', { name: 'Close', exact: true }).click()
  await expect(edit).toBeFocused()
  expect(page.url()).toBe(address)
})
