// Governance's console (part 5, GV-01 to GV-03): a body and a post made on the Committee screen, a term
// recorded, the post's screen showing it, and the term ended; then Your posts (GV-06, GV-22). Each passes axe.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const manager = { kind: 'person', accountId: `acc_governance_${stamp}`, name: 'Gov Manager', assurance: 'strong', reassertedAt: stamp, grants: ['core.settings.manage', 'core.organisation.edit', 'core.modules.manage', 'core.account.create', 'governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage'].map(grant) }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const bodyName = `Committee ${stamp}`
const holder = `Hollie Holder ${stamp}`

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

let holderId = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
  const send = async (method: 'put' | 'post', url: string, data: object) => {
    const response = await api[method](url, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.ok(), `${url}: ${await response.text()}`).toBe(true)
    return response.json()
  }
  await send('put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.organisation.year-end', value: '07-31' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await send('put', '/api/core/modules/governance', { on: true })
  holderId = (await send('post', '/api/core/accounts', { name: holder, address: `hollie.${stamp}@example.org` })).id
  await api.dispose()
})

test.describe('as a committee manager', () => {
  test.use({ extraHTTPHeaders: as(manager) })

  test('makes a body and a post, records a term and ends it', async ({ page, request }) => {
    await visit(page, '/console/governance')
    await expect(page.getByRole('heading', { name: 'Committee', level: 1 })).toBeVisible()
    await noViolations(page)

    await page.getByRole('button', { name: 'New body' }).click()
    await page.getByRole('dialog').getByLabel('Name').fill(bodyName)
    await noViolations(page)
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('heading', { name: bodyName })).toBeVisible()

    await page.getByRole('button', { name: `New post in ${bodyName}` }).click()
    await page.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Treasurer')
    await expect(page.getByRole('dialog').getByLabel('Key')).toHaveValue('treasurer')
    await noViolations(page)
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('link', { name: 'Treasurer' })).toBeVisible()
    await expect(page.getByText('Vacant').first()).toBeVisible()
    await noViolations(page)

    const posts = await (await request.get('/api/governance/committee')).json() as { bodies: { body: { name: string }, posts: { post: { id: string } }[] }[] }
    const postId = posts.bodies.find(b => b.body.name === bodyName)!.posts[0]!.post.id
    const recorded = await request.post(`/api/governance/posts/${postId}/terms`, { data: { accountId: holderId, capacity: 'elected', startsOn: '2026-08-01' }, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(recorded.ok(), await recorded.text()).toBe(true)

    await page.getByRole('link', { name: 'Treasurer' }).click()
    await expect(page.getByRole('heading', { name: 'Treasurer', level: 1 })).toBeVisible()
    await expect(page.getByText(holder)).toBeVisible()
    await expect(page.getByText('In office')).toBeVisible()
    await noViolations(page)

    await page.getByRole('button', { name: `Actions for ${holder}'s term` }).click()
    await page.getByRole('menuitem', { name: 'End this term' }).click()
    await page.getByRole('dialog').getByLabel('Why').click()
    await page.getByRole('option', { name: 'Recorded in error' }).click()
    await noViolations(page)
    await page.getByRole('dialog').getByRole('button', { name: 'Remove term' }).click()
    await expect(page.getByText('Nobody has held this post yet')).toBeVisible()
  })
})

test.describe('as a holder', () => {
  test('is asked how they are shown, chooses on Your posts, and can resign', async ({ page, playwright }) => {
    const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
    const send = async (url: string, data: object) => {
      const response = await api.post(url, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
      expect(response.ok(), `${url}: ${await response.text()}`).toBe(true)
      return response.json()
    }
    const { id: bodyId } = await send('/api/governance/bodies', { name: `Board ${stamp}` })
    const { id: postId } = await send(`/api/governance/bodies/${bodyId}/posts`, { key: `secretary-${stamp}`, name: 'Secretary', termRule: 'open' })
    await send(`/api/governance/posts/${postId}/terms`, { accountId: holderId, capacity: 'elected', startsOn: '2026-08-01' })
    await api.dispose()

    await page.setExtraHTTPHeaders(as({ kind: 'person', accountId: holderId, name: holder, assurance: 'strong', reassertedAt: stamp, grants: [] }))
    await visit(page, '/account')
    await expect(page.getByText('Choose how you are shown as Secretary')).toBeVisible()
    await visit(page, '/account/posts')
    await expect(page.getByRole('heading', { name: 'Your posts', level: 1 })).toBeVisible()
    await expect(page.getByText('You have not said yet whether your name is shown')).toBeVisible()
    await noViolations(page)

    await page.getByRole('button', { name: 'Change how you are shown as Secretary' }).click()
    await page.getByRole('dialog').getByLabel('Show my name on the public committee page').check()
    await page.getByRole('dialog').getByLabel('Name to show').fill('H. Holder')
    await noViolations(page)
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('The public committee page shows you as H. Holder.')).toBeVisible()

    await page.getByRole('button', { name: 'Resign as Secretary' }).click()
    await noViolations(page)
    await page.getByRole('dialog').getByRole('button', { name: 'Resign' }).click()
    await expect(page.getByText('You have resigned as Secretary', { exact: true })).toBeVisible()
  })
})
