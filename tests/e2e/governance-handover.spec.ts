// Governance's handover (GV-12 to GV-14): a manager writes a post's checklist and opens its pack early;
// the outgoing holder adds a note and marks it ready; the incoming holder, not yet in the console, receives it
// from Your posts. Axe on each screen.
import { test, expect, type Browser, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const MANAGE = ['core.settings.manage', 'core.organisation.edit', 'core.modules.manage', 'core.account.find', 'core.account.create', 'governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage', 'governance.handover.manage']
const manager = { kind: 'person', accountId: `acc_handover_${stamp}`, name: 'Hana Manager', assurance: 'strong', reassertedAt: stamp, grants: MANAGE.map(grant) }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const postName = `Treasurer ${stamp}`
let postPath = ''
let outgoingId = ''
let incomingId = ''
let packPath = ''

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

// The outgoing holder uses the console as a holder; the incoming one holds nothing yet and comes in through Your posts.
const holder = (accountId: string, name: string) => ({ kind: 'person', accountId, name, assurance: 'strong', reassertedAt: stamp, grants: ['governance.term.view', 'governance.handover.write'].map(grant) })
async function pageAs(browser: Browser, actor: object): Promise<Page> {
  return (await browser.newContext({ extraHTTPHeaders: as(actor) })).newPage()
}

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
  const send = async (method: 'put' | 'post', url: string, data: object) => {
    const response = await api[method](url, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.ok(), `${url}: ${await response.text()}`).toBe(true)
    return response.json()
  }
  await send('put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.organisation.year-end', value: '07-31' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await send('put', '/api/core/modules/governance', { on: true })
  outgoingId = (await send('post', '/api/core/accounts', { name: `Olu Outgoing ${stamp}`, address: `olu.${stamp}@example.org` })).id
  incomingId = (await send('post', '/api/core/accounts', { name: `Ines Incoming ${stamp}`, address: `ines.${stamp}@example.org` })).id
  const body = await send('post', '/api/governance/bodies', { name: `Trustees ${stamp}` })
  const post = await send('post', `/api/governance/bodies/${body.id}/posts`, { key: `treasurer-${stamp}`, name: postName, termRule: 'year_end' })
  postPath = `/console/governance/posts/${post.id}`
  await send('post', `/api/governance/posts/${post.id}/terms`, { accountId: outgoingId, capacity: 'elected', startsOn: '2026-08-01' })
  await api.dispose()
})

test.describe.serial('handover', () => {
  test('a manager writes the checklist and opens the pack early', async ({ browser }) => {
    const page = await pageAs(browser, manager)
    await visit(page, postPath)
    await page.getByRole('tab', { name: 'Handover checklist' }).click()
    await page.getByRole('button', { name: 'Add a line' }).click()
    await page.getByLabel('Line 1', { exact: true }).fill('Change the bank mandate')
    await page.getByRole('button', { name: 'Add a line' }).click()
    await page.getByLabel('Line 2', { exact: true }).fill('Hand over the safe keys')
    await noViolations(page)
    await page.getByRole('button', { name: 'Save checklist' }).click()
    await expect(page.getByText('Checklist saved', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: /More actions|Actions/ }).first().click()
    await page.getByRole('menuitem', { name: 'Open handover' }).click()
    await expect(page.getByRole('heading', { name: `${postName} handover`, level: 1 })).toBeVisible()
    packPath = new URL(page.url()).pathname
    await expect(page.getByText('Change the bank mandate')).toBeVisible()
    await expect(page.getByText('Being written', { exact: true }).first()).toBeVisible()
    await page.context().close()
  })

  test('the outgoing holder ticks a line, writes a note and marks it ready', async ({ browser }) => {
    const page = await pageAs(browser, holder(outgoingId, `Olu Outgoing ${stamp}`))
    await visit(page, packPath)
    await page.getByRole('checkbox', { name: 'Change the bank mandate' }).click()
    await expect(page.getByText(/^Done by Olu Outgoing/)).toBeVisible()
    await page.getByRole('button', { name: 'Add a note' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByLabel('Heading').fill('Suppliers')
    await sheet.getByLabel('Note', { exact: true }).fill('Use the **usual** printer for the accounts.')
    await noViolations(page)
    await sheet.getByRole('button', { name: 'Save note' }).click()
    await expect(page.getByRole('heading', { name: 'Suppliers', level: 3 })).toBeVisible()
    await noViolations(page)

    await page.getByRole('button', { name: 'Mark ready' }).first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mark ready' }).click()
    await expect(page.getByText('Ready', { exact: true }).first()).toBeVisible()
    await expect(page.getByText(/^As at /).first()).toBeVisible()
    await page.screenshot({ path: 'test-results/governance-handover-pack.png', fullPage: true })
    await page.context().close()
  })

  test('the incoming holder receives it', async ({ browser, playwright }) => {
    const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
    const postId = postPath.split('/').at(-1)
    const recorded = await api.post(`/api/governance/posts/${postId}/terms`, { data: { accountId: incomingId, capacity: 'elected', startsOn: '2027-08-01' }, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(recorded.ok(), await recorded.text()).toBe(true)
    await api.dispose()

    const page = await pageAs(browser, { kind: 'person', accountId: incomingId, name: `Ines Incoming ${stamp}`, assurance: 'strong', reassertedAt: stamp, grants: [] })
    await visit(page, '/account/posts')
    await page.getByRole('link', { name: new RegExp(postName) }).click()
    await expect(page).toHaveURL(/\/account\/posts\/handover\//)
    await expect(page.getByRole('heading', { name: 'Suppliers', level: 3 })).toBeVisible()
    await page.getByRole('button', { name: 'Mark as received' }).first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mark as received' }).click()
    await expect(page.getByText('Received', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add a note' })).toHaveCount(0)
    await noViolations(page)
    await page.context().close()
  })
})
