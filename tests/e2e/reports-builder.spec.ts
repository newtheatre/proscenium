// The report builder (REP-12): switching a report with columns to the other kind asks first and names
// what it clears; Go back leaves the report as it was, and switching starts the columns again.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const maker = { kind: 'person', accountId: 'acc_buildermaker', name: 'Bea Builder', assurance: 'strong', reassertedAt: Date.now(), grants: ['reports.report.create', 'reports.people.view', 'box-office.report.view', 'front-of-house.person-hours.read'].map(grant) }
test.use({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(maker) } })

test.beforeAll(async ({ playwright }) => {
  const admin = { ...maker, accountId: 'acc_builderadmin', grants: [grant('core.modules.manage')] }
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: { 'x-test-actor': JSON.stringify(admin) } })
  for (const id of ['finance', 'payments', 'box-office', 'forms', 'calendar-feed', 'front-of-house', 'reports']) {
    const on = await api.put(`/api/core/modules/${id}`, { data: { on: true } })
    expect(on.ok(), `${id}: ${await on.text()}`).toBe(true)
  }
  await api.dispose()
})

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}

test('switching the kind of a report with columns asks first and names what it clears', async ({ page }) => {
  await visit(page, '/console/reports/new?figure=box-office.tickets-sold')
  await expect(page.getByText('C1 · Tickets sold')).toBeVisible()

  const kind = page.getByRole('combobox', { name: 'Report about' })
  await kind.click()
  await page.getByRole('option', { name: 'Named people' }).click()
  const dialog = page.getByRole('dialog', { name: 'Switch this report to named people?' })
  await expect(dialog).toContainText('This clears its column.')
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
  await dialog.getByRole('button', { name: 'Go back' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(kind).toHaveText('Figures')
  await expect(page.getByText('C1 · Tickets sold')).toBeVisible()

  await kind.click()
  await page.getByRole('option', { name: 'Named people' }).click()
  await page.getByRole('dialog', { name: 'Switch this report to named people?' }).getByRole('button', { name: 'Switch and clear' }).click()
  await expect(kind).toHaveText('Named people')
  await expect(page.getByText('Add a figure to start.')).toBeVisible()
})
