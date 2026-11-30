// Elections' first screens: a manager finds a draft in the list, opens New election, adds a motion on
// the overview and reads each tab; a member is told plainly that voting is not open; anyone checks a receipt.
import { test, expect, type Browser, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const DAY = 86_400_000
const MANAGE = ['core.settings.manage', 'core.modules.manage', 'core.account.find', 'elections.election.manage', 'elections.election.view']
const manager = { kind: 'person', accountId: `acc_elections_${stamp}`, name: 'Ellis Manager', assurance: 'strong', reassertedAt: stamp, grants: MANAGE.map(grant) }
const member = { kind: 'person', accountId: `acc_voter_${stamp}`, name: 'Val Voter', assurance: 'strong', reassertedAt: stamp, grants: [] }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const title = `Committee elections ${stamp}`
let electionPath = ''
let electionId = ''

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
  await send('put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await send('put', '/api/core/modules/membership', { on: true })
  await send('put', '/api/core/modules/elections', { on: true })
  const opens = stamp + 30 * DAY
  electionId = (await send('post', '/api/elections', { title, nominationsOpenAt: opens, nominationsCloseAt: opens + 7 * DAY, votingOpensAt: opens + 8 * DAY, votingClosesAt: opens + 10 * DAY })).id
  await send('post', `/api/elections/${electionId}/contests`, { kind: 'seats', title: 'Ordinary members', seats: 3, method: 'stv' })
  await send('post', `/api/elections/${electionId}/officials`, { accountId: manager.accountId, role: 'scrutineer' })
  electionPath = `/console/elections/${electionId}`
  await api.dispose()
})

// Specs share one database: switched back off so later public pages show no membership links.
test.afterAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
  for (const id of ['elections', 'membership']) {
    const response = await api.put(`/api/core/modules/${id}`, { data: { on: false }, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.ok(), `${id}: ${await response.text()}`).toBe(true)
  }
  await api.dispose()
})

test.describe.serial('elections', () => {
  test('a manager finds the draft in the list and opens New election', async ({ browser }) => {
    const page = await pageAs(browser, manager)
    await visit(page, '/console/elections')
    await expect(page.getByRole('row', { name: new RegExp(title) })).toBeVisible()
    await noViolations(page)
    await page.getByRole('link', { name: 'New election' }).click()
    await expect(page.getByRole('heading', { name: 'New election', level: 1 })).toBeVisible()
    await expect(page.getByText('Voting opens').first()).toBeVisible()
    await noViolations(page)
    await page.screenshot({ path: 'test-results/elections-new.png', fullPage: true })
    await page.context().close()
  })

  test('a manager adds a motion and reads each tab of the overview', async ({ browser }) => {
    const page = await pageAs(browser, manager)
    await visit(page, electionPath)
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
    await expect(page.getByText('Next: the returning officer publishes the notice.')).toBeVisible()
    await expect(page.getByText('Ordinary members')).toBeVisible()
    await noViolations(page)

    await page.getByRole('button', { name: 'Add contest' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('radio', { name: 'A motion' }).check()
    await sheet.getByLabel('Title').fill('Constitution')
    await sheet.getByLabel('Wording of the motion').fill('That the constitution be amended.')
    await noViolations(page)
    await sheet.getByRole('button', { name: 'Add contest' }).click()
    await expect(page.getByText('Contest added', { exact: true })).toBeVisible()
    await expect(page.getByText('Constitution', { exact: true })).toBeVisible()

    await page.getByRole('tab', { name: 'Officials' }).click()
    await expect(page.getByRole('list', { name: 'Officials' }).getByText('Scrutineer', { exact: true })).toBeVisible()
    await noViolations(page)
    await page.getByRole('tab', { name: 'Log' }).click()
    await expect(page.getByText('Official appointed')).toBeVisible()
    await noViolations(page)
    await page.screenshot({ path: 'test-results/elections-overview.png', fullPage: true })
    await page.context().close()
  })

  test('a member is told voting is not open, in words, and anyone checks a receipt', async ({ browser }) => {
    const page = await pageAs(browser, member)
    await visit(page, `/elections/${electionId}/vote`)
    await expect(page.getByText('Voting isn\'t open for this election.')).toBeVisible()
    await noViolations(page)

    await visit(page, '/elections/receipt')
    await page.getByRole('textbox', { name: 'Receipt code' }).fill('AAAA-BBBB-CCCC-DDDD')
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(page.getByText('No ballot holds this receipt')).toBeVisible()
    await noViolations(page)

    await visit(page, '/account/elections')
    await expect(page.getByText('There is nothing here yet: no election is open to you, and you have not voted or stood.')).toBeVisible()
    await noViolations(page)
    await page.context().close()
  })
})
