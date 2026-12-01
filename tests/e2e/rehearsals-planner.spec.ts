// The planner in a real browser (screens P1, P2, P5; RH-10, RH-26): a stage manager makes a call on a
// day of the week shown, sees it as a draft, issues the week's call sheet, and drags the call to another day.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const stamp = Date.now() % 1_000_000
const grants = (abilities: string[]) => abilities.map(ability => ({ ability, via: 'test' }))
const manager = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), facts: ['core.member'], grants: grants(['rehearsals.schedule.view', 'core.modules.manage', 'core.settings.manage', 'core.production.create', 'productions.team.view', 'productions.team.manage', 'productions.position.manage', 'rehearsals.schedule.manage', 'rehearsals.settings.manage']) }
const output = fileURLToPath(new URL('../../.output', import.meta.url))
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
let writes = 0
const write = async (api: APIRequestContext, method: 'post' | 'put', path: string, data: object) => {
  const response = await api[method](path, { data, headers: { 'idempotency-key': `e2e-planner-${stamp}-${++writes}` } })
  expect(response.ok(), await response.text()).toBe(true)
  return response.json()
}
// A Monday three weeks ahead, so the week shown is wholly in the future.
const ahead = new Date(Date.now() + 21 * 86_400_000)
const monday = new Date(ahead.getTime() - ((ahead.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10)
const wednesday = new Date(Date.parse(monday) + 2 * 86_400_000).toISOString().slice(0, 10)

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

test.describe.configure({ mode: 'serial' })
test.use(as(manager))
let slug = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  await write(api, 'put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  for (const id of ['productions', 'spaces', 'availability', 'rehearsals']) await write(api, 'put', `/api/core/modules/${id}`, { on: true })
  const production = await write(api, 'post', '/api/core/productions', { title: `The Tempest ${stamp}`, kind: 'own' })
  await write(api, 'put', `/api/rehearsals/productions/${production.id}/schedule`, { firstDate: monday, lastDate: new Date(Date.parse(monday) + 13 * 86_400_000).toISOString().slice(0, 10), defaultPlace: 'The studio' })
  await api.dispose()
  const found = execFileSync('bunx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--persist-to', '../.wrangler/e2e', '--config', 'server/wrangler.json', '--json', '--command', `SELECT slug FROM core_productions WHERE id = '${production.id}'`], { cwd: output, encoding: 'utf8' })
  slug = (JSON.parse(found) as { results: { slug: string }[] }[])[0]!.results[0]!.slug
})

test('makes a call on a day, sees it as a draft, and issues the week\'s call sheet, then prints it', async ({ page }) => {
  await visit(page, `/members/productions/${slug}?tab=rehearsals.rehearsals&week=${monday}`)
  await expect(page.getByRole('heading', { name: 'Planner' })).toBeVisible()
  await noViolations(page)
  await page.getByRole('button', { name: new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(wednesday)), exact: true }).click()
  const panel = page.getByRole('dialog')
  await expect(panel.getByRole('heading', { name: 'New call' })).toBeVisible()
  await panel.getByRole('textbox', { name: 'Title' }).fill('Act 1 blocking')
  await expect(panel.getByRole('textbox', { name: 'Place' })).toHaveValue('The studio')
  await noViolations(page)
  await panel.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Call saved', { exact: true })).toBeVisible()
  const block = page.getByRole('link', { name: /Act 1 blocking/ })
  await expect(block).toContainText('Draft')

  await page.getByRole('button', { name: 'Issue call sheet (1 draft)' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('heading', { name: 'Issue a call sheet' })).toBeVisible()
  await noViolations(page)
  await sheet.getByRole('button', { name: 'Issue, publishing 1 draft' }).click()
  await expect(page.getByText('Call sheet 1 issued', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Issue call sheet', exact: true })).toBeVisible()
  await expect(block).not.toContainText('Draft')

  await page.getByRole('link', { name: /^Sheet 1,/ }).click()
  await expect(page.getByRole('heading', { name: 'Call sheet 1', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Rehearsal: Act 1 blocking' })).toBeVisible()
  await expect(page.getByText('The studio')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Print' })).toBeVisible()
  await noViolations(page)
  // On paper the branded sheet heads the page once, with when it was printed, and the buttons go.
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText(/^Printed /)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Call sheet 1', level: 1 })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Print' })).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Rehearsal: Act 1 blocking' })).toBeVisible()
})

test('lists the call in the console\'s Rehearsals this week, and opens it in the planner', async ({ page }) => {
  await visit(page, `/console/rehearsals?week=${monday}`)
  await expect(page.getByRole('heading', { name: 'Rehearsals this week', level: 1 })).toBeVisible()
  const call = page.getByRole('link', { name: new RegExp(`The Tempest ${stamp}: Rehearsal, Act 1 blocking`) })
  await expect(call).toBeVisible()
  await noViolations(page)
  await page.getByRole('combobox', { name: 'Show' }).click()
  await page.getByRole('option', { name: 'Rooms lost' }).click()
  await expect(call).toBeHidden()
  await page.getByRole('combobox', { name: 'Show' }).click()
  await page.getByRole('option', { name: 'Every call' }).click()
  await call.click()
  await expect(page).toHaveURL(/tab=rehearsals\.rehearsals/)
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Call', exact: true })).toBeVisible()
})

test('drags a call to another day of the week, and undoes it', async ({ page }) => {
  await visit(page, `/members/productions/${slug}?tab=rehearsals.rehearsals&week=${monday}`)
  const label = (day: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(day))
  const column = (day: string) => page.getByRole('listitem').filter({ has: page.getByRole('button', { name: label(day), exact: true }) })
  const friday = new Date(Date.parse(monday) + 4 * 86_400_000).toISOString().slice(0, 10)
  const block = column(wednesday).getByRole('link', { name: /Act 1 blocking/ })
  await expect(block).toBeVisible()
  await noViolations(page)
  const from = (await block.boundingBox())!
  const to = (await column(friday).boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(300)
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
  await expect(column(friday)).toHaveClass(/ring-2/)
  await page.mouse.up()
  await expect(page.getByText(/^Moved to /)).toBeVisible()
  await expect(column(friday).getByRole('link', { name: /Act 1 blocking/ })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Undone', { exact: true })).toBeVisible()
  await expect(column(wednesday).getByRole('link', { name: /Act 1 blocking/ })).toBeVisible()
})
