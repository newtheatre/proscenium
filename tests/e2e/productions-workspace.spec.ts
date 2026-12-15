// My productions and the workspace in a real browser (S13, S14, S15): a team member sees their own
// tasks first, starts the Tasks tab on Mine with its view in the address, and a lead runs the team.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const stamp = Date.now() % 1_000_000
const grants = (abilities: string[]) => abilities.map(ability => ({ ability, via: 'test' }))
const manager = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), grants: grants(['core.modules.manage', 'core.settings.manage', 'core.production.create', 'productions.team.manage', 'productions.position.manage', 'productions.task.manage']) }
const member = { kind: 'person', accountId: `acc_crew${stamp}`, name: 'Jo Crew', assurance: 'strong', reassertedAt: Date.now(), grants: [] }
const lead = { kind: 'person', accountId: `acc_lead${stamp}`, name: 'Lee Lead', assurance: 'strong', reassertedAt: Date.now(), grants: [] }
const output = fileURLToPath(new URL('../../.output', import.meta.url))
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const write = async (api: APIRequestContext, method: 'post' | 'put', path: string, data: object) => {
  const response = await api[method](path, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(response.ok(), await response.text()).toBe(true)
  return response.json()
}
const title = `Hamlet ${stamp}`
const dueOn = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)
let slug = ''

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

test.beforeAll(async ({ playwright }) => {
  // Both hold a role that opens the members' area, written as the Admin screens would.
  const t0 = Date.now() - 60_000
  const sql = [
    ...[member, lead].map(p => `INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES ('${p.accountId}', '${p.name}', 'self', ${t0}, ${t0})`),
    `INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES ('rol_pw${stamp}', 'pw-${stamp}', 'Workspace tests', 0, 1, 0, 'none', ${t0})`,
    ...[member, lead].map((p, i) => `INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES ('grt_pw${i}${stamp}', '${p.accountId}', 'rol_pw${stamp}', 'site', ${t0}, 'acc_e2eowner', ${t0})`),
  ].join('; ')
  execFileSync('bunx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--persist-to', '../.wrangler/e2e', '--config', 'server/wrangler.json', '--command', sql], { cwd: output, stdio: 'pipe' })
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  await write(api, 'put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await write(api, 'put', '/api/core/modules/productions', { on: true })
  const production = await write(api, 'post', '/api/core/productions', { title, kind: 'own' })
  const { departments } = await (await api.get('/api/productions/positions')).json() as { departments: { id: string }[] }
  const crew = await write(api, 'post', '/api/productions/positions', { name: `Props ${stamp}`, departmentTermId: departments[0]!.id })
  const runs = await write(api, 'post', '/api/productions/positions', { name: `Producer ${stamp}`, departmentTermId: departments[0]!.id, lead: true })
  await write(api, 'post', `/api/productions/${production.id}/team`, { accountId: member.accountId, positionId: crew.id })
  await write(api, 'post', `/api/productions/${production.id}/team`, { accountId: lead.accountId, positionId: runs.id })
  await write(api, 'post', `/api/productions/${production.id}/tasks`, { title: `Find the skull ${stamp}`, ownerAccountId: member.accountId, dueOn })
  await write(api, 'post', `/api/productions/${production.id}/tasks`, { title: `Book the hall ${stamp}`, ownerAccountId: lead.accountId, dueOn })
  await api.dispose()
  const found = execFileSync('bunx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--persist-to', '../.wrangler/e2e', '--config', 'server/wrangler.json', '--json', '--command', `SELECT slug FROM core_productions WHERE id = '${production.id}'`], { cwd: output, encoding: 'utf8' })
  slug = (JSON.parse(found) as { results: { slug: string }[] }[])[0]!.results[0]!.slug
})

test.describe('a team member', () => {
  test.use(as(member))

  test('sees their own tasks above their productions and ticks one with Undo', async ({ page }) => {
    await visit(page, '/members/productions')
    const mine = page.getByRole('list', { name: 'My tasks' })
    await expect(mine.getByText(`Find the skull ${stamp}`)).toBeVisible()
    await expect(mine.getByText(`Book the hall ${stamp}`)).toHaveCount(0)
    await expect(page.getByRole('link', { name: new RegExp(title) })).toBeVisible()
    await noViolations(page)
    await mine.getByRole('checkbox', { name: `Find the skull ${stamp} done` }).click()
    await expect(mine.getByText(`Find the skull ${stamp}`)).toHaveCount(0)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(mine.getByText(`Find the skull ${stamp}`)).toBeVisible()
  })

  test('opens the workspace on their tasks, and the Tasks tab on Mine', async ({ page }) => {
    await visit(page, `/members/productions/${slug}`)
    await expect(page.getByRole('list', { name: 'My tasks' }).getByText(`Find the skull ${stamp}`)).toBeVisible()
    await noViolations(page)
    await visit(page, `/members/productions/${slug}?tab=tasks`)
    await expect(page.getByRole('tab', { name: /^Mine/ })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByText(`Book the hall ${stamp}`)).toHaveCount(0)
    // The view and the search are kept in the address, so a reload keeps them.
    await page.getByRole('tab', { name: /^Open/ }).click()
    await expect(page).toHaveURL(/[?&]view=open/)
    await page.getByRole('textbox', { name: 'Search tasks' }).fill('hall')
    await expect(page).toHaveURL(/[?&]q=hall/)
    await visit(page, page.url())
    await expect(page.getByRole('tab', { name: /^Open/ })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('textbox', { name: 'Search tasks' })).toHaveValue('hall')
    await expect(page.getByText(`Book the hall ${stamp}`)).toBeVisible()
    await expect(page.getByText(`Find the skull ${stamp}`)).toHaveCount(0)
    await visit(page, `/members/productions/${slug}?tab=team`)
    await expect(page.getByRole('button', { name: 'Add person' })).toHaveCount(0)
  })
})

test.describe('a lead', () => {
  test.use(as(lead))

  test('runs the team from the workspace', async ({ page }) => {
    await visit(page, `/members/productions/${slug}?tab=team`)
    await expect(page.getByRole('button', { name: 'Add person' })).toBeVisible()
    await expect(page.getByText('Jo Crew').first()).toBeVisible()
    await noViolations(page)
  })
})
