// The console's and Admin's sidebars: sections, the foot (links and the account
// menu), and where the way back sits.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const person = (name: string, grants: ReturnType<typeof grant>[]) => ({ kind: 'person', accountId: `acc_${name.toLowerCase().replace(/\W/g, '')}`, name, grants })
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
const noViolations = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(v => v.id)).toEqual([])

test.describe('console staff who are not administrators', () => {
  test.use(as(person('Cass Console', [grant('gallery.sample.view')])))

  test('the foot has View site, Documentation and the account menu, and no Admin link', async ({ page }) => {
    await visit(page, '/console')
    const foot = page.getByRole('navigation', { name: 'Help and administration' })
    await expect(foot.getByRole('link', { name: 'View site' })).toHaveAttribute('href', '/')
    await expect(foot.getByRole('link', { name: 'Documentation' })).toBeVisible()
    await expect(foot.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0)
    const menu = page.getByRole('button', { name: /Open the menu for Cass Console/ })
    const box = (await menu.boundingBox())!
    expect(box.y).toBeGreaterThan(page.viewportSize()!.height / 2) // at the bottom of the sidebar, not the navbar
    await noViolations(page)
  })

  test('a group is a section that opens, and the group holding the page starts open', async ({ page }) => {
    await visit(page, '/console/gallery/list')
    await expect(page.getByRole('navigation', { name: 'Console' }).getByRole('link', { name: 'Sample list' })).toBeVisible()
    await visit(page, '/console')
    await expect(page.getByRole('navigation', { name: 'Console' }).getByRole('link', { name: 'Sample list' })).toBeHidden()
  })
})

test.describe('an area: several screens under one sidebar entry (UI-42)', () => {
  test.use(as(person('Tab Tabitha', [grant('gallery.sample.view')])))

  test('the sidebar shows the area once, and its pages show each other as tabs', async ({ page }) => {
    await visit(page, '/console/gallery/list')
    const sidebar = page.getByRole('navigation', { name: 'Console' })
    await expect(sidebar.getByRole('link', { name: 'Sample forms' })).toHaveAttribute('href', '/console/gallery/form')
    await expect(sidebar.getByRole('link', { name: 'Sample hand-built form' })).toHaveCount(0)
    // A page outside the area draws no tabs.
    await expect(page.getByRole('navigation', { name: 'Sample forms' })).toHaveCount(0)

    await sidebar.getByRole('link', { name: 'Sample forms' }).click()
    const tabs = page.getByRole('navigation', { name: 'Sample forms' })
    await expect(tabs.getByRole('link', { name: 'Sample form', exact: true })).toHaveAttribute('aria-current', 'page')
    await tabs.getByRole('link', { name: 'Sample hand-built form' }).click()
    await expect(page).toHaveURL(/\/console\/gallery\/hand-form/)
    await expect(page.getByRole('navigation', { name: 'Sample forms' }).getByRole('link', { name: 'Sample hand-built form' })).toHaveAttribute('aria-current', 'page')
    // The area stays the current sidebar entry on either tab.
    await expect(sidebar.getByRole('link', { name: 'Sample forms' })).toHaveAttribute('aria-current', 'page')
    await noViolations(page)
  })

  test('on a phone the tabs stay on one line and scroll sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 }) // not-policy: a phone's screen
    await visit(page, '/console/gallery/form')
    const tabs = page.getByRole('navigation', { name: 'Sample forms' })
    const first = (await tabs.getByRole('link', { name: 'Sample form', exact: true }).boundingBox())!
    const second = (await tabs.getByRole('link', { name: 'Sample hand-built form' }).boundingBox())!
    expect(Math.abs(first.y - second.y)).toBeLessThan(2)
  })
})

test.describe('pinned rows at the top of the console sidebar (UI-49)', () => {
  test.use(as(person('Pia Pinner', [grant('gallery.sample.view')])))
  test.beforeEach(async ({ page }) => {
    expect((await page.request.put('/api/core/navigation/pins', { data: { pins: [] } })).ok()).toBe(true)
  })

  // A change shows at once and saves after: a step that then leaves the page waits for the save.
  const saved = (page: Page, press: () => Promise<void>) => Promise.all([page.waitForResponse(r => r.url().endsWith('/api/core/navigation/pins') && r.request().method() === 'PUT'), press()])

  test('a page is pinned from its header, drawn under Pinned in the person\'s order, arranged and unpinned', async ({ page }) => {
    await visit(page, '/console/gallery/list')
    const pinned = page.getByRole('navigation', { name: 'Pinned' })
    await expect(pinned).toHaveCount(0)

    await saved(page, () => page.getByRole('button', { name: 'Pin Sample list' }).click())
    await expect(pinned.getByRole('link', { name: 'Sample list' })).toHaveAttribute('href', '/console/gallery/list')
    await expect(page.getByRole('button', { name: 'Unpin Sample list' })).toBeVisible()
    // An area is pinned as its one row, from any of its tabs.
    await visit(page, '/console/gallery/hand-form')
    await saved(page, () => page.getByRole('button', { name: 'Pin Sample forms' }).click())
    await expect(pinned.getByRole('link')).toHaveText(['Sample list', 'Sample forms'])
    // The row stays in its group too.
    await expect(page.getByRole('navigation', { name: 'Console' }).getByRole('link', { name: 'Sample forms' })).toBeVisible()

    // Kept on the server: a fresh load draws them again.
    await visit(page, '/console/gallery/hand-form')
    await expect(pinned.getByRole('link')).toHaveText(['Sample list', 'Sample forms'])
    await noViolations(page)

    await page.getByRole('button', { name: 'Arrange pinned entries' }).click()
    const dialog = page.getByRole('dialog', { name: 'Arrange pinned entries' })
    await dialog.getByRole('button', { name: 'Actions for Sample forms' }).click()
    await page.getByRole('menuitem', { name: 'Move up' }).click()
    // The sidebar is behind the dialog, out of reach until it closes; the dialog's list shows the order.
    await expect(dialog.getByRole('listitem')).toHaveText([/Sample forms/, /Sample list/])
    await noViolations(page)
    await dialog.getByRole('button', { name: 'Actions for Sample list' }).click()
    await page.getByRole('menuitem', { name: 'Unpin' }).click()
    await expect(dialog.getByRole('listitem')).toHaveText([/Sample forms/])
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(pinned.getByRole('link')).toHaveText(['Sample forms'])

    await saved(page, () => page.getByRole('button', { name: 'Unpin Sample forms' }).click())
    await expect(pinned).toHaveCount(0)
    await visit(page, '/console/gallery/hand-form')
    await expect(pinned).toHaveCount(0)
  })

  test('on a phone the page header still offers the pin, and the drawer shows the pinned block', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 }) // not-policy: a phone's screen
    await visit(page, '/console/gallery/list')
    await page.getByRole('button', { name: 'Pin Sample list' }).click()
    await page.getByRole('button', { name: 'Open sidebar' }).click()
    await expect(page.getByRole('navigation', { name: 'Pinned' }).getByRole('link', { name: 'Sample list' })).toBeVisible()
    await noViolations(page)
  })
})

test.describe('the console sidebar\'s section headings (UI-50)', () => {
  // A heading is a list item holding no link; a badge's text has the same slot name, deeper down.
  const headings = (page: Page) => page.getByRole('navigation', { name: 'Console' }).locator('li > [data-slot="label"]')

  test.describe('someone whose groups fall in two sections', () => {
    test.use(as(person('Hal Headings', [grant('gallery.sample.view'), grant('core.account.read')])))

    test('sees a heading above each section, and none once the sidebar is collapsed to icons', async ({ page }) => {
      await visit(page, '/console/gallery/list')
      const sidebar = page.getByRole('navigation', { name: 'Console' })
      await expect(headings(page)).toHaveText(['Shows', 'People'])
      // Each section is a list of its own, its heading first.
      await expect(sidebar.getByRole('list').first().getByRole('listitem').first()).toHaveText('Shows')
      await expect(sidebar.getByRole('link', { name: 'Sample list' })).toBeVisible()
      await noViolations(page)

      await page.getByRole('button', { name: 'Collapse sidebar' }).click()
      await expect(headings(page)).toHaveCount(0)
      await expect(sidebar.getByRole('list')).toHaveCount(2)
    })
  })

  test.describe('someone whose groups are all in one section', () => {
    test.use(as(person('Una Onesection', [grant('gallery.sample.view')])))

    test('sees no heading', async ({ page }) => {
      await visit(page, '/console/gallery/list')
      await expect(page.getByRole('navigation', { name: 'Console' }).getByRole('link', { name: 'Sample list' })).toBeVisible()
      await expect(headings(page)).toHaveCount(0)
      await noViolations(page)
    })
  })
})

test.describe('a site owner who runs the console', () => {
  test.use(as({ ...person('Ola Owner', [grant('gallery.sample.view'), grant('core.settings.manage')]), assurance: 'strong', reassertedAt: Date.now() }))

  test('the console foot links to Admin, and there the way back sits at the foot beside the account menu', async ({ page }) => {
    await visit(page, '/console')
    const foot = page.getByRole('navigation', { name: 'Help and administration' })
    const docsHere = (await foot.getByRole('link', { name: 'Documentation' }).boundingBox())!
    expect(docsHere.y).toBeLessThan((await foot.getByRole('link', { name: 'Admin', exact: true }).boundingBox())!.y)
    await foot.getByRole('link', { name: 'Admin', exact: true }).click()
    await expect(page).toHaveURL(/\/admin$/)
    const back = page.getByRole('link', { name: 'Back to console' })
    await expect(back).toBeVisible()
    expect((await back.boundingBox())!.y).toBeGreaterThan(page.viewportSize()!.height / 2)
    await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0) // its own link is not repeated
    await expect(page.getByRole('link', { name: 'View site' })).toHaveAttribute('href', '/')
    // The link to the other shell sits beneath Documentation here as it does in the console.
    const docs = (await page.getByRole('link', { name: 'Documentation' }).boundingBox())!
    expect(docs.y).toBeLessThan((await back.boundingBox())!.y)
    await noViolations(page)
    await back.click()
    await expect(page).toHaveURL(/\/console$/)
  })
})

test.describe('a site owner whose Admin overview has a count that never answers', () => {
  test.use(as({ ...person('Sid Slow', [grant('gallery.sample.view'), grant('gallery.sample.slow'), grant('core.settings.manage')]), assurance: 'strong', reassertedAt: Date.now() }))

  test('the console\'s Admin link still opens the overview, without the card that cannot count', async ({ page }) => {
    await visit(page, '/console')
    await page.getByRole('navigation', { name: 'Help and administration' }).getByRole('link', { name: 'Admin', exact: true }).click()
    await expect(page).toHaveURL(/\/admin$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('Get your theatre ready')).toBeVisible()
    await expect(page.getByText('This card never shows')).toHaveCount(0)
  })
})
