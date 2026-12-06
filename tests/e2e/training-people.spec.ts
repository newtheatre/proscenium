// Training's console people screens (training-records part 5, K5 to K7): who holds a course on K5, the
// matrix, a person's Training tab with an award and a revoke, and K2's People tab, each passing axe.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const manager = { kind: 'person', accountId: `acc_trainingpeople_${stamp}`, name: 'Pat People', assurance: 'strong', reassertedAt: stamp, grants: ['core.settings.manage', 'core.modules.manage', 'core.account.create', 'core.account.read', 'training.course.manage', 'training.course.view', 'training.competency.manage', 'training.record.view', 'training.record.award', 'training.record.revoke', 'training.record.export'].map(grant) }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const course = `Rigging ${stamp}`
const second = `Pyrotechnics ${stamp}`
const competency = `Flyman ${stamp}`
const holder = `Rowan Holder ${stamp}`
const newcomer = `Nia Newcomer ${stamp}`
const ids: { holder?: string, newcomer?: string, courseId?: string } = {}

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
  const send = async (method: 'put' | 'post', url: string, data: object) => {
    const response = await api[method](url, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.ok(), `${url}: ${await response.text()}`).toBe(true)
    return response.json()
  }
  await send('put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await send('put', '/api/core/modules/training', { on: true })
  const live = async (title: string) => {
    const { courseId } = await send('post', '/api/training/courses', { title, expires: true, validFor: 365 * 86_400 })
    await send('put', `/api/training/courses/${courseId}/steps`, { steps: [{ kind: 'practical', title: 'Show you can do it' }] })
    await send('post', `/api/training/courses/${courseId}/publish`, {})
    return courseId as string
  }
  ids.courseId = await live(course)
  await live(second)
  const { competencyId } = await send('post', '/api/training/competencies', { title: competency })
  await send('put', `/api/training/competencies/${competencyId}/routes`, { routes: [{ label: 'Our course', items: [{ kind: 'course', courseId: ids.courseId }] }] })
  await send('post', `/api/training/competencies/${competencyId}/activate`, {})
  ids.holder = (await send('post', '/api/core/accounts', { name: holder, address: `rowan.${stamp}@example.org` })).id
  ids.newcomer = (await send('post', '/api/core/accounts', { name: newcomer, address: `nia.${stamp}@example.org` })).id
  const expiresOn = new Date(stamp + 200 * 86_400_000).toISOString().slice(0, 10)
  await send('post', `/api/training/courses/${ids.courseId}/awards`, { accountId: ids.holder, reason: 'Trained before the system', expiresOn })
  await api.dispose()
})

test.describe('as a training manager', () => {
  test.use({ extraHTTPHeaders: as(manager) })

  test('finds who holds a course and reads the matrix', async ({ page }) => {
    await visit(page, `/console/training/people?course=${ids.courseId}`)
    await expect(page.getByRole('heading', { name: 'People', level: 1 })).toBeVisible()
    await expect(page.getByRole('row', { name: new RegExp(holder) })).toBeVisible()
    await noViolations(page)

    await page.getByRole('link', { name: 'Matrix' }).click()
    await expect(page.getByRole('heading', { name: 'Matrix', level: 1 })).toBeVisible()
    await page.getByLabel('Person').fill(holder)
    const row = page.getByRole('row', { name: new RegExp(holder) })
    await expect(row).toBeVisible()
    await expect(row.getByText('Held', { exact: true })).toBeVisible()
    await noViolations(page)
  })

  test('awards a course on a person\'s Training tab, then revokes it', async ({ page }) => {
    await visit(page, `/console/people/${ids.newcomer}?tab=training.account`)
    await expect(page.getByRole('tab', { name: 'Training' })).toBeVisible()
    await expect(page.getByText('No training records yet.')).toBeVisible()
    await noViolations(page)

    // The account page has its own primary, so the tab's action is an outline button.
    await expect(page.getByRole('button', { name: 'Award directly' })).not.toHaveClass(/(^|\s)bg-primary(\s|$)/)
    await page.getByRole('button', { name: 'Award directly' }).click()
    const award = page.getByRole('dialog', { name: `Award training to ${newcomer}` })
    await award.getByRole('button', { name: /^Course/ }).click()
    await page.getByRole('option', { name: second }).click()
    await award.getByLabel('Reason').fill('Trained at another theatre')
    await award.getByRole('group', { name: /^Valid until/ }).getByRole('spinbutton').first().click()
    await page.keyboard.type(new Date(stamp + 180 * 86_400_000).toISOString().slice(0, 10).split('-').reverse().join(''))
    await noViolations(page)
    await award.getByRole('button', { name: 'Award', exact: true }).click()
    await expect(page.getByText(`${newcomer} holds ${second}`).first()).toBeVisible()
    await expect(page.getByRole('main').getByText(second, { exact: true })).toBeVisible()

    await page.getByRole('button', { name: `More actions for ${second}` }).click()
    await page.getByRole('menuitem', { name: 'Revoke' }).click()
    const revoke = page.getByRole('dialog', { name: `Revoke ${newcomer}'s ${second} training?` })
    await revoke.getByRole('combobox', { name: 'Why' }).click()
    await page.getByRole('option', { name: 'Entered in error' }).click()
    await revoke.getByLabel('Note').fill('Awarded to the wrong person')
    await noViolations(page)
    await revoke.getByRole('button', { name: 'Revoke training' }).click()
    await expect(page.getByText(`${newcomer}'s ${second} training is revoked`).first()).toBeVisible()
    await expect(page.getByRole('main').getByText('Revoked', { exact: true })).toBeVisible()
  })

  test('lists who holds a course on its People tab', async ({ page }) => {
    await visit(page, `/console/training/courses/${ids.courseId}?tab=people`)
    await expect(page.getByRole('link', { name: new RegExp(holder) })).toBeVisible()
    await noViolations(page)
  })
})
