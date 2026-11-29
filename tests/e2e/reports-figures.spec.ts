// The Figures catalogue (REP-17): every figure the reader may read, under its module, with what it
// counts, its unit, how its totals work and what it breaks down by; a figure the reader may not read is left out.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const reader = { kind: 'person', accountId: 'acc_figuresreader', name: 'Fern Figures', assurance: 'strong', reassertedAt: Date.now(), grants: ['reports.report.view', 'box-office.report.view'].map(grant) }
test.use({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(reader) } })

test.beforeAll(async ({ playwright }) => {
  const admin = { ...reader, accountId: 'acc_figuresadmin', grants: [grant('core.modules.manage')] }
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: { 'x-test-actor': JSON.stringify(admin) } })
  for (const id of ['finance', 'payments', 'box-office', 'reports']) {
    const on = await api.put(`/api/core/modules/${id}`, { data: { on: true } })
    expect(on.ok(), `${id}: ${await on.text()}`).toBe(true)
  }
  await api.dispose()
})

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}

test('the catalogue explains each figure the reader may read and finds one by its words', async ({ page }) => {
  await visit(page, '/console/reports/figures')
  await expect(page.getByRole('heading', { level: 1, name: 'Figures' })).toBeVisible()
  const gross = page.getByRole('listitem').filter({ hasText: 'Gross takings' })
  await expect(gross).toContainText('What was paid for tickets and everything sold with them, before refunds.')
  await expect(gross).toContainText('Money')
  await expect(gross).toContainText('By performance')
  await expect(page.getByRole('heading', { name: 'Box office' })).toBeVisible()
  await expect(page.getByText('Spent', { exact: true })).toHaveCount(0)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])

  await page.getByRole('button', { name: 'Search figures' }).click()
  await page.getByRole('searchbox', { name: 'Search figures' }).fill('refunds')
  await expect(page.getByRole('listitem').filter({ hasText: 'Gross takings' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Tickets sold' })).toHaveCount(0)
})
