// Governance's meetings (GV-23, GV-29): a manager builds the agenda and sends it, a holder sends their
// apologies, the manager gives an action, and the holder deals with both from My account. Axe on each screen.
import { test, expect, type Browser, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const DAY = 86_400_000
const MANAGE = ['core.settings.manage', 'core.organisation.edit', 'core.modules.manage', 'core.account.find', 'core.account.create', 'governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage', 'governance.meeting.manage']
const manager = { kind: 'person', accountId: `acc_meetings_${stamp}`, name: 'Mo Manager', assurance: 'strong', reassertedAt: stamp, grants: MANAGE.map(grant) }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const title = `Committee meeting ${stamp}`
let meetingPath = ''
let holderId = ''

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
  await send('put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.organisation.year-end', value: '07-31' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await send('put', '/api/core/modules/governance', { on: true })
  holderId = (await send('post', '/api/core/accounts', { name: `Hal Holder ${stamp}`, address: `hal.${stamp}@example.org` })).id
  const body = await send('post', '/api/governance/bodies', { name: `Executive ${stamp}` })
  await send('post', '/api/governance/bodies', { name: `Board ${stamp}` })
  const post = await send('post', `/api/governance/bodies/${body.id}/posts`, { key: `secretary-${stamp}`, name: `Secretary ${stamp}`, termRule: 'year_end' })
  await send('post', `/api/governance/posts/${post.id}/terms`, { accountId: holderId, capacity: 'elected', startsOn: '2026-08-01' })
  const startsAt = stamp + 14 * DAY
  const meeting = await send('post', '/api/governance/meetings', { bodyId: body.id, kind: 'ordinary', title, startsAt, endsAt: startsAt + 2 * 3_600_000, place: 'Green room' })
  meetingPath = `/console/governance/meetings/${meeting.id}`
  await api.dispose()
})

test.describe.serial('meetings', () => {
  test('a manager finds the draft, adds an item and sends the agenda', async ({ browser }) => {
    const page = await pageAs(browser, manager)
    await visit(page, '/console/governance/meetings')
    await page.getByRole('button', { name: 'New meeting' }).click()
    await expect(page.getByRole('dialog').getByLabel('Title')).toBeVisible()
    await noViolations(page)
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('link', { name: new RegExp(title) }).click()
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
    await expect(page.getByText('3. Matters arising', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Add item' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByLabel('Title').fill('Summer budget')
    await sheet.getByRole('checkbox', { name: 'Members only' }).check()
    await noViolations(page)
    await sheet.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Added Summer budget', { exact: true })).toBeVisible()
    await expect(page.getByText('4. Summer budget', { exact: true })).toBeVisible()
    await noViolations(page)

    await page.getByRole('button', { name: 'Send agenda' }).first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Send agenda' }).click()
    await expect(page.getByText('Agenda sent', { exact: true }).first()).toBeVisible()
    await page.getByRole('tab', { name: 'Attendance' }).click()
    await expect(page.getByText(`Hal Holder ${stamp}`)).toBeVisible()
    await noViolations(page)
    await page.screenshot({ path: 'test-results/governance-meeting.png', fullPage: true })
    await page.context().close()
  })

  test('a holder sends their apologies', async ({ browser }) => {
    const holder = { kind: 'person', accountId: holderId, name: `Hal Holder ${stamp}`, assurance: 'strong', reassertedAt: stamp, grants: [grant('governance.meeting.view')] }
    const page = await pageAs(browser, holder)
    await visit(page, meetingPath)
    await page.getByRole('button', { name: 'Send apologies' }).click()
    await expect(page.getByText('Apologies sent', { exact: true })).toBeVisible()
    await expect(page.getByText('You have sent your apologies for this meeting.')).toBeVisible()
    await noViolations(page)
    await page.context().close()
  })

  test('a manager gives an action to a post', async ({ browser }) => {
    const page = await pageAs(browser, manager)
    await visit(page, meetingPath)
    await page.getByRole('tab', { name: 'Actions' }).click()
    await page.getByRole('button', { name: 'New action' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByLabel('What is to be done').fill('Book the room for the AGM')
    await sheet.getByRole('button', { name: /^Post/ }).click()
    await page.getByRole('option', { name: `Secretary ${stamp}` }).click()
    await noViolations(page)
    await sheet.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Action added', { exact: true })).toBeVisible()
    await expect(page.getByText('Book the room for the AGM')).toBeVisible()
    await noViolations(page)
    await page.context().close()
  })

  test('the holder finds both on My account, withdraws their apologies and marks the action done', async ({ browser }) => {
    const holder = { kind: 'person', accountId: holderId, name: `Hal Holder ${stamp}`, assurance: 'strong', reassertedAt: stamp, grants: [grant('governance.meeting.view')] }
    const page = await pageAs(browser, holder)
    await visit(page, '/account/meetings')
    await expect(page.getByText(title)).toBeVisible()
    await noViolations(page)
    await page.getByRole('button', { name: `Withdraw apologies for ${title}` }).click()
    await expect(page.getByText('Apologies withdrawn', { exact: true })).toBeVisible()
    // Withdrawing can be undone from its toast, which sends them again.
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByRole('button', { name: `Withdraw apologies for ${title}` })).toBeVisible()

    await visit(page, '/account/actions')
    await expect(page.getByText('Book the room for the AGM')).toBeVisible()
    await noViolations(page)
    await page.getByRole('button', { name: 'Actions for Book the room for the AGM' }).click()
    await page.getByRole('menuitem', { name: 'Mark as done' }).click()
    await expect(page.getByText('Marked as done', { exact: true })).toBeVisible()
    await expect(page.getByText('Nothing to do', { exact: true })).toBeVisible()
    await page.context().close()
  })

  test('a manager adds an action from Actions with all bodies shown, choosing the body in the window', async ({ browser }) => {
    const page = await pageAs(browser, manager)
    await visit(page, '/console/governance/actions')
    await page.getByRole('button', { name: 'New action' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('button', { name: /^Body/ }).click()
    await page.getByRole('option', { name: `Executive ${stamp}` }).click()
    await sheet.getByLabel('What is to be done').fill('Send the accounts to the auditor')
    await sheet.getByRole('button', { name: /^Post/ }).click()
    await page.getByRole('option', { name: `Secretary ${stamp}` }).click()
    await noViolations(page)
    await sheet.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Action added', { exact: true })).toBeVisible()
    await expect(page.getByText('Send the accounts to the auditor')).toBeVisible()
    await page.context().close()
  })
})
