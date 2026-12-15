// One festival end to end as a festival-first site: its programme imported from the festival's own
// sheet (C-63), published on the board (PP-06), announced (FS-2), read and starred by a visitor
// (TT-1, PL-1), at /events (TT-11), counted at the door and watched on control (AT-1), and reported (FE-23).
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const owner = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.modules.manage', 'core.settings.manage', 'festival.settings.manage'].map(grant) }
const director = {
  kind: 'person', accountId: 'acc_festdirector', name: 'Dee Director', assurance: 'strong', reassertedAt: Date.now(),
  grants: ['festival.festival.manage', 'festival.control.view', 'festival.attendance.view', 'festival.sheet.note', 'core.programme.import', 'core.production.view', 'core.production.create',
    'core.production.edit', 'core.production.publish', 'core.performance.schedule', 'core.season.manage', 'core.venue.manage', 'programme-planning.plan.manage', 'programme-planning.plan.publish',
    'programme-planning.entry.decide', 'box-office.ticket.admit'].map(grant),
}
const visitor = { kind: 'person', accountId: 'acc_festvisitor', name: 'Vic Visitor', assurance: 'basic', grants: [] }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const BASE = 'http://localhost:8788'
const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const name = `Summer Fest ${RUN}`
const main = `Main Stage ${RUN}`
const studio = `Studio ${RUN}`

// London dates around now; the festival runs from yesterday to the day after tomorrow, so today's
// operating day is inside it whatever the hour.
const londonDate = (offsetDays: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(Date.now() + offsetDays * 86_400_000)
const [yesterday, today, tomorrow, dayAfter] = [-1, 0, 1, 2].map(londonDate) as [string, string, string, string]
const minutesToNightEnd = (at: number) => {
  const [hour, minute] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at).split(':').map(Number) as [number, number]
  return (((4 * 60 - (hour * 60 + minute)) % 1440) + 1440) % 1440 // not-policy: core.locale.day-start's default, 04:00
}
const spaces: Record<string, { venueId: string, spaceId: string }> = {}
let seasonId = ''
let seasonSlug = ''
let festivalId = ''

test.describe.configure({ mode: 'serial' })

async function ok(response: Awaited<ReturnType<APIRequestContext['get']>>) {
  expect(response.status(), await response.text()).toBeLessThan(300)
  return response.json()
}

async function visit(page: Page, url: string) {
  const response = await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
  return response
}

const noViolations = async (page: Page) => {
  await page.mouse.move(0, 0)
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`), page.url()).toEqual([])
}

async function siteShape(playwright: typeof import('@playwright/test'), value: 'theatre' | 'festival') {
  const admin = await playwright.request.newContext({ baseURL: BASE, ...as(owner) })
  await ok(await admin.put('/api/core/settings', { data: { changes: [{ key: 'festival.site.shape', value }], confirm: true } }))
  await admin.dispose()
}

test.beforeAll(async ({ playwright }) => {
  const admin = await playwright.request.newContext({ baseURL: BASE, ...as(owner) })
  for (const id of ['public-site', 'festival', 'programme-planning', 'finance', 'payments', 'box-office', 'front-of-house', 'reports'])
    await ok(await admin.put(`/api/core/modules/${id}`, { data: { on: true } }))
  await admin.dispose()
  const api = await playwright.request.newContext({ baseURL: BASE, ...as(director) })
  for (const venue of [main, studio]) spaces[venue] = await ok(await api.post('/api/core/venues', { data: { name: venue } }))
  seasonId = (await ok(await api.post('/api/core/seasons', { data: { name, startsOn: yesterday, endsOn: dayAfter } }))).id
  festivalId = (await ok(await api.post('/api/festival/festivals', { data: { seasonId } }))).festivalId
  await ok(await api.put(`/api/festival/festivals/${festivalId}/days`, { data: { days: [yesterday, today, tomorrow, dayAfter].map(operatingDay => ({ operatingDay, label: null, gridFrom: null, gridUntil: null, note: null })) } }))
  await ok(await api.put(`/api/festival/festivals/${festivalId}/columns`, { data: { columns: [main, studio].map(v => ({ spaceId: spaces[v]!.spaceId, shortLabel: null, colour: null, shown: true })) } }))
  seasonSlug = (await ok(await api.get(`/api/festival/festivals/${festivalId}`))).season.slug
  await api.dispose()
})
test.afterAll(async ({ playwright }) => siteShape(playwright, 'theatre'))
test.use(as(director))

test('the director imports the festival\'s own sheet, with Venue and Duration columns', async ({ page }) => {
  const sheet = ['reference,title,category,venue,date,starts,duration_minutes,summary',
    `F1,Brass Band ${RUN},Play,${main},${dayAfter},18:30,45,A brass band.`,
    `F2,Short Play ${RUN},Play,${studio},${dayAfter},19:00,30,A short play.`,
    `F3,Late Set ${RUN},Play,${main},${dayAfter},20:00,20,A late set.`].join('\n')
  // Importing starts from a button on Productions, not a sidebar entry (UI-42).
  await visit(page, '/console/programme/productions')
  await expect(page.getByRole('navigation', { name: 'Console' }).getByRole('link', { name: 'Import a programme' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Import a programme' }).filter({ visible: true }).first().click()
  await expect(page).toHaveURL(/\/console\/programme\/import$/)
  await page.getByRole('button', { name: 'New import' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type="file"]').setInputFiles({ name: 'festival.csv', mimeType: 'text/csv', buffer: Buffer.from(sheet) })
  await dialog.getByRole('combobox', { name: 'Season' }).click()
  await page.getByRole('option', { name }).click()
  await dialog.getByRole('button', { name: 'Read it' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Cannot come in')).toBeVisible()
  await noViolations(page)
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Apply import' }).click()
  await expect(page.getByText('Applied', { exact: true }).first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Dates made')).toBeVisible()
})

test('the director brings the imported shows onto the board and publishes them', async ({ page }) => {
  const plan = await ok(await page.request.post(`/api/programme-planning/seasons/${seasonId}/plan`, { data: {}, headers: { 'idempotency-key': `plan-${RUN}` } }))
  const { productions } = await ok(await page.request.get(`/api/programme-planning/plans/${plan.planId}/productions`)) as { productions: { id: string, title: string }[] }
  expect(productions.map(p => p.title).sort()).toEqual([`Brass Band ${RUN}`, `Late Set ${RUN}`, `Short Play ${RUN}`])
  for (const p of productions) {
    await ok(await page.request.post(`/api/programme-planning/plans/${plan.planId}/bring`, { data: { productionId: p.id }, headers: { 'idempotency-key': `bring-${p.id}` } }))
    await ok(await page.request.patch(`/api/core/productions/${p.id}`, { data: { effectsConfirmedNone: true, advisoriesConfirmedNone: true } }))
  }
  await ok(await page.request.post(`/api/core/seasons/${seasonId}/state`, { data: { to: 'published' } }))
  await visit(page, `/console/programme/${seasonSlug}/board?day=${dayAfter}`)
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  const review = page.getByRole('dialog')
  await expect(review.getByRole('definition').first()).toHaveText('3')
  await expect(review.getByText('Productions made public')).toBeVisible()
  await noViolations(page)
  await review.getByRole('button', { name: 'Publish 3 performances' }).click()
  await expect(review).toBeHidden()
  await expect(page.getByText('3 performances scheduled').first()).toBeVisible()
})

test('publishing the programme announces the festival, and a visitor reads its timetable and stars an event (FS-2)', async ({ page, browser }) => {
  await expect.poll(async () => (await ok(await page.request.get(`/api/festival/festivals/${festivalId}`))).state, { timeout: 30_000 }).toBe('announced')
  await visit(page, `/console/festival/${festivalId}`)
  await expect(page.getByText('Running').first()).toBeVisible()
  await noViolations(page)

  const context = await browser.newContext(as(visitor))
  const public_ = await context.newPage()
  await visit(public_, `/festival/${seasonSlug}/${dayAfter}`)
  await expect(public_.getByRole('link', { name: `Brass Band ${RUN}` })).toBeVisible()
  await expect(public_.getByRole('link', { name: `Short Play ${RUN}` })).toBeVisible()
  await noViolations(public_)
  await public_.getByRole('button', { name: `Add Short Play ${RUN} to my plan` }).first().click()
  await expect(public_.getByRole('button', { name: `Remove Short Play ${RUN} from my plan` }).first()).toBeVisible()
  // The List or Grid choice is kept for the next day, not reset to the screen's width.
  await public_.getByRole('button', { name: 'List', exact: true }).click()
  await expect(public_).toHaveURL(/view=list/)
  await visit(public_, `/festival/${seasonSlug}/${tomorrow}`)
  await expect(public_.getByRole('button', { name: 'List', exact: true, pressed: true })).toBeVisible()
  await visit(public_, `/festival/${seasonSlug}/plan`)
  await expect(public_.getByRole('heading', { name: 'My plan', level: 1 })).toBeVisible()
  await expect(public_.getByText(`Short Play ${RUN}`).first()).toBeVisible()
  await noViolations(public_)
  await context.close()
})

test('as a festival-first site, /events is the timetable and a show\'s page lives under it', async ({ page, playwright }) => {
  await siteShape(playwright, 'festival')
  await visit(page, `/events?day=${dayAfter}`)
  await expect(page.getByRole('link', { name: `Late Set ${RUN}` })).toBeVisible()
  await noViolations(page)
  const slug = `brass-band-${RUN}`
  await visit(page, `/shows/${slug}`)
  await expect(page).toHaveURL(new RegExp(`/events/${slug}$`))
  await expect(page.getByRole('heading', { name: `Brass Band ${RUN}`, level: 1 })).toBeVisible()
})

test('people counted in while the doors are open show on festival control, and in attendance', async ({ page }) => {
  // A show whose doors are open now and which starts later in tonight's show night (it ends at 04:00);
  // core refuses to schedule a started show, so the last minutes wait for the next night instead.
  if (minutesToNightEnd(Date.now()) <= 2) {
    test.setTimeout(300_000)
    await page.waitForTimeout((minutesToNightEnd(Date.now()) + 1) * 60_000)
  }
  const made = await ok(await page.request.post('/api/core/productions', { data: { title: `Doors Open ${RUN}`, kind: 'event', seasonId } }))
  const category = (await ok(await page.request.get(`/api/core/productions?season=${seasonId}`))).rows.find((r: { categoryTermId: string | null }) => r.categoryTermId).categoryTermId
  await ok(await page.request.patch(`/api/core/productions/${made.id}`, { data: { summary: 'Doors open.', categoryTermId: category, effectsConfirmedNone: true, advisoriesConfirmedNone: true } }))
  await ok(await page.request.post(`/api/core/productions/${made.id}/publish`, { data: {} }))
  const now = Date.now()
  const start = now + Math.min(20, minutesToNightEnd(now) - 1) * 60_000
  const date = await ok(await page.request.post(`/api/core/productions/${made.id}/performances`, { data: { ...spaces[studio], startsAt: start, endsAt: start + 60 * 60_000, doorsAt: start - 30 * 60_000, capacity: 100 } }))
  await ok(await page.request.post(`/api/core/performances/${date.id}/schedule`, { data: {} }))
  const tap = () => `hct_${Array.from({ length: 26 }, () => 'abcdefghijklmnopqrstuvwxyz234567'[Math.floor(Math.random() * 32)]).join('')}`
  await ok(await page.request.post(`/api/box-office/performances/${date.id}/headcount/taps`, { data: { deviceLabel: 'Studio door', items: [{ kind: 'in', id: tap(), quantity: 12, at: Date.now() }] } }))

  await visit(page, '/live/festival')
  const tile = page.getByRole('region', { name: studio }).or(page.getByRole('listitem').filter({ hasText: `Doors Open ${RUN}` })).first()
  await expect(tile).toContainText(`Doors Open ${RUN}`)
  await expect(tile).toContainText('12 of 100')
  await noViolations(page)

  await visit(page, `/console/festival/${festivalId}/attendance`)
  await expect(page.getByRole('heading', { name: 'Attendance' })).toBeVisible()
  await expect(page.getByRole('table').first()).toContainText('12')
  await noViolations(page)
})
