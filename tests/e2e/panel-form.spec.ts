// A form in a panel (PageForm, UI-04): Cancel puts it back as it was, and what is typed into it
// afterwards still asks before the page is left.
import { test, expect, type Page } from '@playwright/test'

const admin = { kind: 'person', accountId: 'acc_panelform', name: 'Pat Panel', assurance: 'strong', reassertedAt: Date.now(), grants: [{ ability: 'core.vocabulary.manage', via: 'test' }] }
test.use({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(admin) } })

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}

test('a panel cancelled once opens clean and still asks before its next changes are left', async ({ page }) => {
  await visit(page, '/account')
  // Within the app, so Back below is the app's own navigation rather than a new page load.
  await page.evaluate(() => (window as unknown as { useNuxtApp: () => { $router: { push: (to: string) => Promise<unknown> } } }).useNuxtApp().$router.push('/admin/vocabularies'))
  await expect(page.getByRole('heading', { level: 1, name: 'Lists' })).toBeVisible()
  const panel = page.getByRole('dialog', { name: 'New list' })
  const ask = page.getByRole('dialog', { name: 'Leave this page?' })

  await page.getByRole('button', { name: 'New list' }).click()
  await panel.getByLabel('Name').fill('Ushers')
  await panel.getByRole('button', { name: 'Cancel' }).click()
  await ask.getByRole('button', { name: 'Leave' }).click()
  await expect(panel).toBeHidden()

  await page.getByRole('button', { name: 'New list' }).click()
  await expect(panel.getByLabel('Name')).toHaveValue('')
  await panel.getByLabel('Name').fill('Stewards')
  await page.evaluate(() => history.back())
  await expect(ask).toBeVisible()
  await ask.getByRole('button', { name: 'Go back' }).click()
  await expect(page).toHaveURL(/\/admin\/vocabularies/)
  await expect(panel.getByLabel('Name')).toHaveValue('Stewards')
})
