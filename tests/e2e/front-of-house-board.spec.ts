// Front of house in a real browser (ui-review proposals of 6 December 2026): on the Tonight board a
// lead not yet arrived has one solid button, a figure links to its source, and People's targets are soft.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = `${Date.now() % 1_000_000}`
const manager = {
  kind: 'person', accountId: 'acc_fohboardmanager', name: 'Max Board', assurance: 'strong', reassertedAt: Date.now(),
  grants: ['core.settings.manage', 'core.modules.manage', 'core.venue.manage', 'core.production.create', 'core.performance.schedule', 'front-of-house.duty.manage', 'front-of-house.shift.manage', 'front-of-house.crew-call.manage'].map(grant),
}
const lead = {
  kind: 'person', accountId: `acc_fohlead${stamp}`, name: 'Lou Lead', assurance: 'basic',
  grants: ['front-of-house.shift.view', 'front-of-house.assignment.check-in', 'box-office.ticket.admit'].map(grant),
}
const steward = { accountId: `acc_fohsteward${stamp}` }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
let performanceId = ''
let crewCallId = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  const send = async (path: string, data: unknown, method: 'post' | 'put' = 'post') => {
    const response = await api[method](path, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true)
    return response.json()
  }
  await send('/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }], confirm: true }, 'put')
  for (const id of ['finance', 'payments', 'box-office', 'front-of-house']) await send(`/api/core/modules/${id}`, { on: true }, 'put')
  const venue = await send('/api/core/venues', { name: `Board hall ${stamp}` })
  const production = await send('/api/core/productions', { title: `Board Show ${stamp}`, kind: 'own' })
  // Starts in 80 minutes and both are called an hour before, so their window opened ten minutes ago.
  performanceId = (await send(`/api/core/productions/${production.id}/performances`, { venueId: venue.venueId, spaceId: venue.spaceId, startsAt: Date.now() + 80 * 60_000 })).id
  await send(`/api/core/performances/${performanceId}/schedule`, {})
  for (const [name, isLead, who] of [[`Duty manager ${stamp}`, true, lead.accountId], [`Steward ${stamp}`, false, steward.accountId]] as const) {
    const duty = (await send('/api/front-of-house/duties', { name, isLead, callBeforeMinutes: 60, stayAfterMinutes: 30 })).dutyId
    const shift = (await send(`/api/front-of-house/performances/${performanceId}/shifts`, { dutyId: duty, places: 1 })).shiftId
    await send(`/api/front-of-house/shifts/${shift}/publish`, {})
    await send(`/api/front-of-house/shifts/${shift}/assign`, { accountId: who, override: true })
  }
  // A crew call that is closed but has not ended, so archiving it is refused.
  crewCallId = (await send('/api/front-of-house/crew-calls', { name: `Board call ${stamp}`, startsOn: '2031-06-01', endsOn: '2031-06-03' })).crewCallId
  await send(`/api/front-of-house/crew-calls/${crewCallId}/state`, { to: 'open' })
  await send(`/api/front-of-house/crew-calls/${crewCallId}/state`, { to: 'closed' })
  await api.dispose()
})

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
async function noViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}
const SOLID = /(^|\s)bg-primary(\s|$)/
const SOFT = /(^|\s)bg-primary\/10(\s|$)/

test.describe('the lead on the night', () => {
  test.use(as(lead))

  test('the People list marks a waiting person arrived with a soft button, not a solid one', async ({ page }) => {
    await visit(page, `/live/front-of-house/${performanceId}/people`)
    const mark = page.getByRole('button', { name: /^Mark arrived: .+$/ })
    await expect(mark).toHaveClass(SOFT)
    await expect(mark).not.toHaveClass(SOLID)
    await noViolations(page)
  })

  test('each figure is a link to where it comes from', async ({ page }) => {
    await visit(page, `/live/front-of-house/${performanceId}`)
    const figures = page.getByRole('region', { name: 'Figures' })
    await expect(figures.getByRole('link', { name: /^In: / })).toHaveAttribute('href', `/live/door/${performanceId}`)
    await noViolations(page)
  })

  test('"I\'m here" is the only solid button until it is pressed, then the next timing leads', async ({ page }) => {
    await visit(page, `/live/front-of-house/${performanceId}`)
    const here = page.getByRole('button', { name: 'I\'m here' })
    const open = page.getByRole('button', { name: 'Open the house' })
    await expect(here).toHaveClass(SOLID)
    await expect(open).toHaveClass(SOFT)
    await expect(open).not.toHaveClass(SOLID)
    await here.click()
    await expect(here).toHaveCount(0)
    await expect(open).toHaveClass(SOLID)
  })
})

test.describe('the crew call manager', () => {
  test.use(as(manager))

  test('a refused primary action shows above the tabs, whichever tab is open', async ({ page }) => {
    await visit(page, `/console/front-of-house/crew-calls/${crewCallId}`)
    await page.getByRole('tab', { name: 'Crew', exact: true }).click()
    await page.getByRole('button', { name: 'Archive', exact: true }).click()
    await expect(page.getByText('A crew call can be archived only after it ends.')).toBeVisible()
    await noViolations(page)
  })
})
