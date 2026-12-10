// Schedules (REP-14): a reader schedules a production's Sales and attendance to themselves from the
// report, finds it on the Schedules page in words, and pauses it from the row's menu.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const grant = (ability: string) => ({ ability, via: 'test' })
const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const reader = { kind: 'person', accountId: `acc_schedule${RUN}`, name: 'Sam Schedule', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.production.view', 'core.production.create', 'reports.report.view', 'box-office.report.view'].map(grant) }
test.use(as(reader))
let production = ''

test.beforeAll(async ({ playwright }) => {
  const admin = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as({ ...reader, accountId: `acc_scheduleadmin${RUN}`, grants: [grant('core.modules.manage')] }) })
  for (const id of ['finance', 'payments', 'box-office', 'reports']) {
    const on = await admin.put(`/api/core/modules/${id}`, { data: { on: true } })
    expect(on.ok(), `${id}: ${await on.text()}`).toBe(true)
  }
  await admin.dispose()
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(reader) })
  production = (await (await api.post('/api/core/productions', { data: { title: `Scheduled Play ${RUN}`, kind: 'own' } })).json()).id
  await api.dispose()
})

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}

test('a report is scheduled from its page, listed in words and paused', async ({ page }) => {
  await visit(page, `/console/reports/box-office.sales-and-attendance?scope=production:${production}`)
  await page.getByRole('button', { name: 'Schedule', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Schedule this report' })
  await expect(dialog.getByText('Sent to you.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Schedule', exact: true }).click()
  await expect(page.getByText('Schedule made', { exact: true })).toBeVisible()

  await visit(page, '/console/reports/schedules')
  const row = page.getByRole('listitem').filter({ hasText: 'Sales and attendance' }).first()
  await expect(row).toContainText('Mondays at 07:00, all of it')
  await expect(row).toContainText('Running')
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
  await row.getByRole('button', { name: /^Actions for the schedule of/ }).click()
  await page.getByRole('menuitem', { name: 'Pause' }).click()
  await expect(row).toContainText('Paused')
})

test('Reports is one sidebar entry, and Schedules is one of its tabs (UI-42)', async ({ page }) => {
  await visit(page, '/console/reports/schedules')
  const sidebar = page.getByRole('navigation', { name: 'Console' })
  await expect(sidebar.getByRole('link', { name: 'Reports', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(sidebar.getByRole('link', { name: 'Schedules', exact: true })).toHaveCount(0)
  const tabs = page.getByRole('navigation', { name: 'Reports', exact: true })
  await expect(tabs.getByRole('link', { name: 'Schedules', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(tabs.getByRole('link', { name: 'Reports', exact: true })).toHaveAttribute('href', '/console/reports')
})
