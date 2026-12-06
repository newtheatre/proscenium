// Room booking requests and a booking in a real browser (SP-18, SP-19, SP-25): the queue grouped by how
// soon each request lapses, a booking's "What happened" tab, and a move that changes nothing saying why.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const stamp = Date.now() % 1_000_000
const grants = (abilities: string[]) => abilities.map(ability => ({ ability, via: 'test' }))
const manager = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), facts: ['core.member'], grants: grants(['core.modules.manage', 'core.settings.manage', 'spaces.bookable.manage', 'spaces.purpose.manage', 'spaces.booking.decide', 'spaces.booking.manage']) }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const write = async (api: APIRequestContext, method: 'post' | 'put', path: string, data: object) => {
  const response = await api[method](path, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(response.ok(), await response.text()).toBe(true)
  return response.json()
}
const purpose = (name: string, approval: 'automatic' | 'approval') => ({ name, description: null, tier: 5, openTo: 'bookers', needsProduction: false, approval, maxLengthMinutes: null, maxAheadDays: null, minNoticeMinutes: null, mayRepeat: true, canBeBumped: true, requirements: [] })
// Ten in the morning some days from now, an hour long.
const hour = (days: number) => {
  const at = new Date(Date.now() + days * 86_400_000)
  at.setUTCHours(10, 0, 0, 0)
  return { startsAt: at.getTime(), endsAt: at.getTime() + 3_600_000 }
}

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
let booked = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  await write(api, 'put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await write(api, 'put', '/api/core/modules/spaces', { on: true })
  const { bookableId } = await write(api, 'post', '/api/spaces/bookables', { name: `Rehearsal van ${stamp}`, control: 'own' })
  await write(api, 'put', `/api/spaces/bookables/${bookableId}/hours`, { alwaysOpen: true, hours: [] })
  const asked = (await write(api, 'post', '/api/spaces/purposes', purpose(`Read-through ${stamp}`, 'approval'))).purposeId
  const straight = (await write(api, 'post', '/api/spaces/purposes', purpose(`Get-out ${stamp}`, 'automatic'))).purposeId
  const ask = (title: string, days: number, purposeId: string) => write(api, 'post', '/api/spaces/bookings', { bookableId, purposeId, ...hour(days), title, notes: null, attendees: null })
  await ask(`Soon ${stamp}`, 1, asked)
  await ask(`Far off ${stamp}`, 40, asked)
  booked = (await ask(`Booked ${stamp}`, 20, straight)).bookingId
  await api.dispose()
})

test('groups the requests by how soon each lapses', async ({ page }) => {
  await visit(page, '/console/spaces/requests')
  await expect(page.getByRole('heading', { name: 'Booking requests', level: 1 })).toBeVisible()
  const soon = page.getByRole('list', { name: 'Starts within the notice' })
  const later = page.getByRole('list', { name: 'Later' })
  await expect(soon.getByRole('link', { name: new RegExp(`Soon ${stamp}`) })).toBeVisible()
  await expect(later.getByRole('link', { name: new RegExp(`Far off ${stamp}`) })).toBeVisible()
  await expect(soon.getByRole('link', { name: new RegExp(`Far off ${stamp}`) })).toHaveCount(0)
  await noViolations(page)
})

test('names a booking\'s own events "What happened", and says why a move that changes nothing cannot be made', async ({ page }) => {
  await visit(page, `/members/spaces/bookings/${booked}`)
  await expect(page.getByRole('tab', { name: 'What happened' })).toBeVisible()
  await page.getByRole('tab', { name: 'What happened' }).click()
  await expect(page.getByRole('tabpanel', { name: 'What happened' }).getByText('Booked', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: `More actions for Booked ${stamp}` }).click()
  await page.getByRole('menuitem', { name: 'Change time or room' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Move booking' })).toBeEnabled()
  await dialog.getByRole('button', { name: 'Move booking' }).click()
  await expect(dialog.getByText('This is the room and time it is booked for now.')).toBeVisible()
  await noViolations(page)
})
