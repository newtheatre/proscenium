// The Numbers tab (REP-18): a producer granted reports on their own production sees its Sales and
// attendance there, with a way into Reports, and no Numbers tab on anyone else's production.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const maker = { kind: 'person', accountId: 'acc_numbersmaker', name: 'Max Maker', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.production.view', 'core.production.create', 'core.modules.manage'].map(ability => ({ ability, via: 'test' })) }
let mine = ''
let theirs = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(maker) })
  for (const id of ['finance', 'payments', 'box-office', 'reports']) {
    const on = await api.put(`/api/core/modules/${id}`, { data: { on: true } })
    expect(on.ok(), `${id}: ${await on.text()}`).toBe(true)
  }
  const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  mine = (await (await api.post('/api/core/productions', { data: { title: `Counted Play ${RUN}`, kind: 'own' } })).json()).id
  theirs = (await (await api.post('/api/core/productions', { data: { title: `Other Play ${RUN}`, kind: 'own' } })).json()).id
  await api.dispose()
})

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}

test('a producer sees Numbers on their production and nothing for another', async ({ browser }) => {
  const record = { type: 'core.production', id: mine }
  const producer = { kind: 'person', accountId: 'acc_numbersproducer', name: 'Pat Producer', assurance: 'strong', reassertedAt: Date.now(), grants: [{ ability: 'core.production.view', via: 'test' }, ...['reports.report.view', 'box-office.report.view'].map(ability => ({ ability, record, via: 'test' }))] }
  const context = await browser.newContext(as(producer))
  const page = await context.newPage()
  await visit(page, `/console/programme/productions/${mine}`)
  await page.getByRole('tab', { name: 'Money' }).click()
  await expect(page.getByRole('region', { name: 'Numbers', exact: true })).toBeVisible()
  await expect(page.getByText('Tickets sold').first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open in Reports' })).toHaveAttribute('href', new RegExp(`^/console/reports/box-office\\.sales-and-attendance\\?scope=production(:|%3A)${mine}$`))
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])

  await visit(page, `/console/programme/productions/${theirs}`)
  await expect(page.getByRole('tab').first()).toBeVisible()
  // Numbers was all of Money this producer may open, so the group goes with it (UI-46).
  await expect(page.getByRole('tab', { name: 'Money' })).toHaveCount(0)
  await context.close()
})

test('a report prints as its question and figures alone, on A4, with the day it was printed (REP-27)', async ({ browser }) => {
  const record = { type: 'core.production', id: mine }
  const producer = { kind: 'person', accountId: 'acc_numbersprinter', name: 'Pip Printer', assurance: 'strong', reassertedAt: Date.now(), grants: [{ ability: 'core.production.view', via: 'test' }, ...['reports.report.view', 'box-office.report.view'].map(ability => ({ ability, record, via: 'test' }))] }
  const context = await browser.newContext(as(producer))
  const page = await context.newPage()
  await visit(page, `/console/reports/box-office.sales-and-attendance?scope=production:${mine}`)
  await expect(page.getByText('Tickets sold').first()).toBeVisible()
  await expect(page.getByText(/^Printed /)).toBeHidden()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText(/^Printed /)).toBeVisible()
  await expect(page.locator('#console')).toBeHidden()
  // Only the sheet prints: the page's own description and controls stay on screen.
  await expect(page.getByText('Tickets sold', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/^Tickets sold and complimentary/)).toBeHidden()
  await context.close()
})
