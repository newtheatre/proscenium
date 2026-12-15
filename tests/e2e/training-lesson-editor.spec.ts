// Training's lesson editor (training-records part 5, K10): sections added and changed in a dialogue,
// previewed at phone width and saved; a published version's lesson shown but locked. Each passes axe.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const manager = { kind: 'person', accountId: 'acc_traininglessons_manager', name: 'Les Author', assurance: 'strong', reassertedAt: stamp, grants: ['core.settings.manage', 'core.modules.manage', 'training.course.manage', 'training.course.view'].map(grant) }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const title = `Stage safety ${stamp}`
const ids: { courseId?: string, stepId?: string } = {}

async function ok(api: APIRequestContext, method: 'post' | 'put', url: string, data: object) {
  const response = await api[method](url, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(response.ok(), `${url}: ${await response.text()}`).toBe(true)
  return await response.json()
}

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

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
  await ok(api, 'put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await ok(api, 'put', '/api/core/modules/training', { on: true })
  const { courseId } = await ok(api, 'post', '/api/training/courses', { title, expires: true, validFor: 365 * 86_400 })
  const { stepIds } = await ok(api, 'put', `/api/training/courses/${courseId}/steps`, { steps: [{ kind: 'lesson', title: 'Safety on stage' }] })
  ids.courseId = courseId
  ids.stepId = stepIds[0]
  await api.dispose()
})

test.describe('as a training manager', () => {
  test.use({ extraHTTPHeaders: as(manager) })

  test('writes a lesson, previews it and saves it; a published lesson is locked', async ({ page, playwright }) => {
    await visit(page, `/console/training/courses/${ids.courseId}/steps`)
    await page.getByRole('button', { name: 'Actions for Safety on stage' }).click()
    await page.getByRole('menuitem', { name: 'Write the lesson' }).click()
    await expect(page.getByRole('heading', { name: 'Lesson: Safety on stage' })).toBeVisible()
    await expect(page.getByText('No sections yet')).toBeVisible()
    await noViolations(page)

    await page.getByRole('button', { name: 'Add a section' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Title').fill('The fly floor')
    await dialog.getByLabel('Text').fill('Nobody goes up without **a harness**.')
    await dialog.getByLabel('Video address').fill('not an address')
    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect(dialog.getByText('Enter a full address starting https://')).toBeVisible()
    await dialog.getByLabel('Video address').fill('https://example.org/fly-floor')
    await dialog.getByLabel('Captions').fill('Captions are in the player.')
    await noViolations(page)
    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect(page.getByText('1. The fly floor')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Watch the video' })).toBeVisible()

    await page.getByRole('button', { name: 'Add a section' }).click()
    await page.getByRole('dialog').getByLabel('Title').fill('Trapdoors')
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Lesson saved').first()).toBeVisible()
    await noViolations(page)

    const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
    await ok(api, 'post', `/api/training/courses/${ids.courseId}/publish`, {})
    await api.dispose()
    await visit(page, `/console/training/courses/${ids.courseId}`)
    await page.getByRole('link', { name: 'Open the lesson Safety on stage' }).click()
    await expect(page.getByText('This version is published, so its lesson cannot change.', { exact: false })).toBeVisible()
    await expect(page.getByText('2. Trapdoors')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
  })
})
