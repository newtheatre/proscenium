// Training's online steps for a learner (training-records part 5, M10 and M11): a lesson worked through
// section by section, past a practice that is not open, then a quiz failed and passed, each passing axe.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const manager = { kind: 'person', accountId: 'acc_trainingonline_manager', name: 'Olu Online', assurance: 'strong', reassertedAt: stamp, grants: ['core.settings.manage', 'core.modules.manage', 'training.course.manage', 'training.course.view', 'forms.form.create', 'forms.form.edit', 'forms.form.publish', 'forms.form.mark'].map(grant) }
const learner = { kind: 'person', accountId: `acc_trainingonline_${stamp}`, name: 'Lou Learner', assurance: 'strong', reassertedAt: stamp, facts: ['core.member'], grants: ['training.course.view'].map(grant) }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const title = `Fire safety ${stamp}`
const EXITS = [{ id: 'left', label: 'Stage left' }, { id: 'right', label: 'Stage right' }]
const QUIZ = {
  format: 1,
  pages: [{ id: 'page-1', title: 'Fire', items: [{ kind: 'question', id: 'exit', key: 'exit', type: 'choice.single', label: 'Which is the nearest exit?', dataClass: 'internal', required: true, options: EXITS, answer: { correct: ['left'] } }] }],
  marking: { passMark: 1, show: 'score' },
}

async function ok(api: APIRequestContext, method: 'post' | 'put' | 'patch', url: string, data: object) {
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

async function quizForm(api: APIRequestContext, courseId: string): Promise<string> {
  const { formId } = await ok(api, 'post', '/api/forms/forms', { title: `Fire quiz ${stamp}` })
  await ok(api, 'patch', `/api/forms/forms/${formId}`, { retentionDays: 365 })
  const form = await (await api.get(`/api/forms/forms/${formId}`)).json()
  const saved = await ok(api, 'put', `/api/forms/forms/${formId}/draft`, { definition: QUIZ, editRevision: form.draft.editRevision })
  await ok(api, 'post', `/api/forms/forms/${formId}/publish`, { editRevision: saved.editRevision })
  await ok(api, 'put', `/api/forms/slots/training.quiz/${courseId}/${formId}`, { audience: 'signed_in', opensAt: null, closesAt: null, responseCap: null, onePerPerson: false, status: 'active' })
  return formId
}

let slug = ''
test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
  await ok(api, 'put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await ok(api, 'put', '/api/core/modules/training', { on: true })
  const { courseId } = await ok(api, 'post', '/api/training/courses', { title, expires: true, validFor: 365 * 86_400 })
  const formId = await quizForm(api, courseId)
  const { stepIds } = await ok(api, 'put', `/api/training/courses/${courseId}/steps`, { steps: [{ kind: 'lesson', title: 'Fire safety basics' }, { kind: 'quiz', title: 'Fire quiz', formId, maxAttempts: 3, retryAfter: 86_400, showAnswers: 'after-each' }] })
  await ok(api, 'put', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections`, { sections: [
    { kind: 'content', title: 'Why it matters', body: 'Every show starts with **knowing the exits**.' },
    { kind: 'practice', title: 'Try the evacuation screen', scenarioId: 'training.not-a-scenario' },
    { kind: 'content', title: 'Where to meet', body: 'Meet at the assembly point.' },
  ] })
  await ok(api, 'post', `/api/training/courses/${courseId}/publish`, {})
  slug = (await (await api.get(`/api/training/courses/${courseId}`)).json()).course.slug
  await api.dispose()
})

test.describe('as a learner', () => {
  test.use({ extraHTTPHeaders: as(learner) })

  test('works through a lesson a section at a time', async ({ page }) => {
    await visit(page, `/members/training/courses/${slug}`)
    await page.getByRole('link', { name: 'Start the lesson' }).first().click()
    await expect(page.getByRole('heading', { name: 'Why it matters' })).toBeVisible()
    await expect(page.getByText('1 of 3')).toBeVisible()
    await noViolations(page)

    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByRole('heading', { name: 'Try the evacuation screen' })).toBeVisible()
    await expect(page.getByText('This practice isn\'t available at the moment. You can carry on.')).toBeVisible()
    await page.getByRole('button', { name: 'Sections' }).click()
    await expect(page.getByRole('dialog').getByText('Where to meet')).toBeVisible()
    await noViolations(page)
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'I\'ve tried it' }).click()
    await expect(page.getByRole('heading', { name: 'Where to meet' })).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page.getByRole('heading', { name: 'Try the evacuation screen' })).toBeVisible()
    await page.getByRole('button', { name: 'I\'ve tried it' }).click()
    await page.getByRole('button', { name: 'Done' }).click()
    await expect(page.getByText('Lesson done').first()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Fire quiz', level: 1 })).toBeVisible()
    await visit(page, `/members/training/courses/${slug}`)
    await expect(page.getByText('Done', { exact: true }).first()).toBeVisible()
  })

  test('fails a quiz, tries again and passes', async ({ page }) => {
    await visit(page, `/members/training/courses/${slug}`)
    await page.getByRole('link', { name: 'Take the quiz' }).first().click()
    await expect(page.getByRole('heading', { name: 'Fire quiz', level: 1 })).toBeVisible()
    await noViolations(page)

    await page.getByRole('radio', { name: 'Stage right' }).check()
    await page.getByRole('button', { name: 'Send answers' }).click()
    await expect(page.getByText('Which is the nearest exit?')).toBeVisible()
    await expect(page.getByText('1 of 3 tries used')).toBeVisible()
    await noViolations(page)

    await page.getByRole('button', { name: 'Try again' }).click()
    await page.getByRole('radio', { name: 'Stage left' }).check()
    await page.getByRole('button', { name: 'Send answers' }).click()
    await expect(page.getByText('Passed', { exact: true }).first()).toBeVisible()
    await expect(page.getByText(`You now hold ${title}`)).toBeVisible()
    await page.getByRole('link', { name: 'Back to the course' }).click()
    await expect(page).toHaveURL(new RegExp(`/members/training/courses/${slug}$`))
  })
})
