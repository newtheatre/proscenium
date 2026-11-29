// Training's competency page for a learner (training-records part 5, M13): every way to hold it with
// what the person already has, the nearest way's next course, and the competency on My training once held.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const manager = { kind: 'person', accountId: 'acc_trainingways_manager', name: 'Wyn Ways', assurance: 'strong', reassertedAt: stamp, grants: ['core.settings.manage', 'core.modules.manage', 'core.account.create', 'training.course.manage', 'training.course.view', 'training.competency.manage', 'training.record.award'].map(grant) }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const competency = `Flyman ${stamp}`
const courses = { ropes: `Rope work ${stamp}`, rig: `Rigging ${stamp}`, elsewhere: `Flying elsewhere ${stamp}` }
const ids: Record<string, string> = {}
let slug = ''
let learner = {}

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
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

const award = (api: APIRequestContext, courseId: string, accountId: string) =>
  ok(api, 'post', `/api/training/courses/${courseId}/awards`, { accountId, reason: 'Trained before the system', expiresOn: new Date(stamp + 200 * 86_400_000).toISOString().slice(0, 10) })

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
  await ok(api, 'put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await ok(api, 'put', '/api/core/modules/training', { on: true })
  for (const [key, title] of Object.entries(courses)) {
    const { courseId } = await ok(api, 'post', '/api/training/courses', { title, expires: true, validFor: 365 * 86_400 })
    await ok(api, 'put', `/api/training/courses/${courseId}/steps`, { steps: [{ kind: 'practical', title: 'Show you can do it' }] })
    await ok(api, 'post', `/api/training/courses/${courseId}/publish`, {})
    ids[key] = courseId
  }
  const { competencyId } = await ok(api, 'post', '/api/training/competencies', { title: competency })
  await ok(api, 'put', `/api/training/competencies/${competencyId}/routes`, { routes: [
    { label: 'Elsewhere', items: [{ kind: 'course', courseId: ids.elsewhere }] },
    { label: 'Our two courses', items: [{ kind: 'course', courseId: ids.ropes }, { kind: 'course', courseId: ids.rig }] },
  ] })
  await ok(api, 'post', `/api/training/competencies/${competencyId}/activate`, {})
  slug = (await (await api.get(`/api/training/competencies/${competencyId}`)).json()).competency.slug
  const { id } = await ok(api, 'post', '/api/core/accounts', { name: 'Lin Learner', address: `lin.${stamp}@example.org` })
  learner = { kind: 'person', accountId: id, name: 'Lin Learner', assurance: 'strong', reassertedAt: stamp, facts: ['core.member'], grants: [grant('training.course.view')] }
  await award(api, ids.ropes!, id)
  ids.learner = id
  await api.dispose()
})

test('shows every way to a competency and leads to the nearest, then lists it once held', async ({ page, playwright }) => {
  await page.setExtraHTTPHeaders(as(learner))
  await visit(page, `/members/training/competencies/${slug}`)
  await expect(page.getByRole('heading', { name: `How to become a ${competency}`, level: 1 })).toBeVisible()
  await expect(page.getByText('1 of 2')).toBeVisible()
  await expect(page.getByRole('link', { name: `Open ${courses.rig}` }).first()).toBeVisible()
  await noViolations(page)

  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
  await award(api, ids.rig!, ids.learner!)
  await api.dispose()
  await visit(page, '/members/training/mine')
  await page.getByRole('link', { name: new RegExp(competency) }).click()
  await expect(page.getByText('You hold this until', { exact: false })).toBeVisible()
  await noViolations(page)
})
