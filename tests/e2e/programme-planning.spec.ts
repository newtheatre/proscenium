// Programme planning in a real browser: start a season's plan and fill its tray (PP-01, PP-02), the
// Day view (PP-03), the entries list (screen 5), the call's offered slots (screens 7 and 8), and an entry accepted, dragged onto a space and published (PP-04, PP-06, PP-07).
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const owner = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.modules.manage', 'core.settings.manage'].map(grant) }
const programmer = { kind: 'person', accountId: 'acc_planprogrammer', name: 'Pat Programmer', assurance: 'strong', reassertedAt: Date.now(), grants: ['programme-planning.plan.manage', 'programme-planning.plan.publish', 'programme-planning.entry.decide', 'core.production.view', 'core.production.create', 'core.season.manage', 'core.venue.manage'].map(grant) }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const seasonName = `Planning ${RUN}`
const draftTitle = `Draft Play ${RUN}`
let seasonId = ''

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ playwright }) => {
  const admin = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(owner) })
  const zone = await admin.put('/api/core/settings', { data: { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }], confirm: true } })
  expect(zone.status(), await zone.text()).toBe(200)
  const on = await admin.put('/api/core/modules/programme-planning', { data: { on: true } })
  expect(on.status(), await on.text()).toBe(200)
  await admin.dispose()
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(programmer) })
  const season = await api.post('/api/core/seasons', { data: { name: seasonName, startsOn: '2034-01-01', endsOn: '2034-06-30' } })
  expect(season.status(), await season.text()).toBe(200)
  seasonId = (await season.json()).id as string
  const made = await api.post('/api/core/productions', { data: { title: draftTitle, kind: 'own', seasonId } })
  expect(made.status(), await made.text()).toBe(200)
  const venue = await api.post('/api/core/venues', { data: { name: `Board Hall ${RUN}` } })
  expect(venue.status(), await venue.text()).toBe(200)
  await api.dispose()
})
test.use(as(programmer))

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
const noViolations = async (page: Page) => {
  await page.mouse.move(0, 0)
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

test('a programmer starts a plan, adds an entry and brings a draft production onto the board', async ({ page }) => {
  await visit(page, '/console/programme')
  // Plans is a tab of Seasons, not a sidebar entry of its own (UI-42).
  const tabs = page.getByRole('navigation', { name: 'Seasons', exact: true })
  await expect(tabs.getByRole('link', { name: 'Seasons', exact: true })).toBeVisible()
  await expect(tabs.getByRole('link', { name: 'Plans', exact: true })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Console' }).getByRole('link', { name: 'Plans', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: `Start a plan for ${seasonName}` }).click()
  await expect(page.getByRole('heading', { name: seasonName })).toBeVisible()
  await expect(page.getByText('Nothing waiting')).toBeVisible()
  await noViolations(page)

  await page.getByRole('button', { name: 'More actions' }).filter({ visible: true }).click()
  await page.getByRole('menuitem', { name: 'Add an entry' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Add an entry' }).click()
  await expect(dialog.getByText('This is needed.')).toBeVisible()
  await dialog.getByLabel('Working title').fill('Brass Quintet')
  await dialog.getByRole('button', { name: 'Add an entry' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Brass Quintet', { exact: true })).toBeVisible()
  await expect(page.getByText('To decide · No running time · 0 of 1 placed')).toBeVisible()

  await page.getByRole('button', { name: 'More actions' }).filter({ visible: true }).click()
  await page.getByRole('menuitem', { name: 'Bring a production' }).click()
  const bringing = page.getByRole('dialog')
  await bringing.getByRole('button', { name: 'Production', exact: true }).click()
  await page.getByRole('option', { name: draftTitle }).click()
  await bringing.getByRole('button', { name: 'Bring a production' }).click()
  await expect(bringing).toBeHidden()
  const rows = page.getByRole('list').filter({ hasText: 'Brass Quintet' }).getByRole('listitem')
  await expect(rows.first()).toContainText(draftTitle)
  await expect(rows.nth(1)).toContainText('Brass Quintet')
  await noViolations(page)

  await visit(page, '/console/programme')
  await expect(page.getByRole('link', { name: new RegExp(seasonName) })).toContainText('0 of 1 placed · 1 to decide')
})

test('the entries list shows the plan\'s entries and filters them (screen 5)', async ({ page }) => {
  await visit(page, '/console/programme')
  await page.getByRole('link', { name: new RegExp(seasonName) }).click()
  await expect(page.getByRole('heading', { name: seasonName })).toBeVisible()
  await visit(page, `${page.url().split('?')[0]}/entries`)
  await expect(page.getByRole('heading', { name: 'Entries' })).toBeVisible()
  await expect(page.getByText('Brass Quintet', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(draftTitle, { exact: true }).first()).toBeVisible()
  await noViolations(page)
})

test('the call page offers a slot made from start times, drawn in the Season view (screens 4, 7 and 8)', async ({ page }) => {
  await visit(page, '/console/programme')
  await page.getByRole('link', { name: new RegExp(seasonName) }).click()
  await page.getByRole('link', { name: 'Call and slots' }).click()
  await expect(page.getByRole('heading', { name: 'Call and slots', level: 1 })).toBeVisible()
  await expect(page.getByText('No slots offered yet')).toBeVisible()
  await noViolations(page)

  await page.getByRole('button', { name: 'Add slot' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('Week one')
  await expect(dialog.getByText('3 performances in these days.')).toBeVisible()
  await noViolations(page)
  await dialog.getByRole('button', { name: 'Add slot' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Week one', { exact: true })).toBeVisible()
  await expect(page.getByText(/0 of 1 taken/)).toBeVisible()
  await noViolations(page)

  // Screen 4: the Season view draws the slot as a band below its space.
  await visit(page, page.url().replace(/\/call$/, '/board?view=season'))
  await expect(page.getByRole('tab', { name: 'Season' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('table')).toContainText('Week one')
  await noViolations(page)
})

test('the board shows a day at a time, spaces across, and moves on fourteen days', async ({ page }) => {
  await visit(page, '/console/programme')
  await page.getByRole('link', { name: new RegExp(seasonName) }).click()
  await page.getByRole('link', { name: 'Open the board' }).click()
  await expect(page.getByRole('heading', { name: '1 January 2034' })).toBeVisible()
  await expect(page.getByRole('tab', { name: /\d/ })).toHaveCount(14)
  await expect(page.getByRole('region', { name: `Board Hall ${RUN}` })).toBeVisible()
  await expect(page.getByText('Nothing placed on this day yet.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Earlier' })).toBeDisabled()
  await noViolations(page)
  await page.getByRole('tab', { name: 'Tue 3 Jan' }).click()
  await expect(page.getByRole('heading', { name: '3 January 2034' })).toBeVisible()
  await page.getByRole('button', { name: 'Later' }).click()
  await expect(page.getByRole('heading', { name: '15 January 2034' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Earlier' })).toBeEnabled()
})

test('a programmer accepts an entry, drags it onto a space and publishes the season', async ({ page }) => {
  const overview = await page.request.get(`/api/programme-planning/seasons/${seasonId}`)
  const planId = (await overview.json()).plan.id as string
  const added = await page.request.post(`/api/programme-planning/plans/${planId}/entries`, { data: { title: 'Night Music', kind: 'own', minutes: 90 }, headers: { 'idempotency-key': `e2e-${RUN}-entry` } })
  expect(added.status(), await added.text()).toBe(200)

  await visit(page, `/console/programme/${seasonId}/board?day=2034-01-03`)
  await page.getByRole('button', { name: 'Actions for Night Music' }).click()
  await page.getByRole('menuitem', { name: 'Accept' }).click()
  await expect(page.getByText('Night Music accepted. It is now a draft production.').first()).toBeVisible()

  const handle = page.getByRole('button', { name: 'Drag Night Music onto the board' })
  const column = page.getByRole('region', { name: `Board Hall ${RUN}` })
  const placed = page.getByRole('region', { name: 'Placed on this day' })
  const nightMusic = placed.getByRole('listitem').filter({ hasText: 'Night Music' })
  const tray = page.getByRole('listitem').filter({ has: handle })
  // A drag is a gesture timed against the page's animation frames, so a missed one is tried again,
  // measuring afresh each time; it stops as soon as the show is placed.
  await expect(async () => {
    if (await nightMusic.count()) return
    await page.mouse.up()
    // The day is taller than the window, so "if needed" could leave 09:00 and the grip off screen: put the
    // column's top (09:00) at the top of what scrolls, then bring the tray's row into view beside it.
    await column.evaluate(el => el.scrollIntoView({ block: 'start' }))
    await tray.evaluate(el => el.scrollIntoView({ block: 'nearest' }))
    await expect(handle).toBeInViewport({ ratio: 1 })
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    const grip = (await handle.boundingBox())!
    const row = (await tray.boundingBox())!
    const space = (await column.boundingBox())!
    const from = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 }
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + 20, from.y + 10, { steps: 4 })
    // The row's top edge lands two hours into the day, which starts at 09:00.
    const to = { x: space.x + space.width / 2, y: space.y + 2 * 56 + (from.y - row.y) }
    await page.mouse.move(to.x, to.y, { steps: 12 })
    // dnd-kit settles the target and the dragged shape on animation frames: drop only once both have.
    await expect(column).toHaveAttribute('data-drop-target', 'true', { timeout: 3_000 }).catch(async (error) => {
      const view = await page.evaluate(({ x, y }) => ({ width: innerWidth, height: innerHeight, scrollY, under: document.elementFromPoint(x, y)?.closest('[aria-label]')?.getAttribute('aria-label') ?? null }), to)
      console.log('board drag missed', JSON.stringify({ from, to, grip, row, space, view }))
      throw error
    })
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    await page.mouse.up()
    await expect(nightMusic).toBeVisible({ timeout: 5_000 })
  }).toPass({ timeout: 45_000 })
  await expect(nightMusic).toContainText('11:00')
  await noViolations(page)

  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  const review = page.getByRole('dialog')
  await review.getByRole('button', { name: 'Publish 1 performance' }).click()
  await expect(review).toBeHidden()
  await expect(page.getByText('1 performance scheduled').first()).toBeVisible()
  await expect(placed.getByRole('listitem').filter({ hasText: 'Night Music' })).toContainText('Scheduled')
})
