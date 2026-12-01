// Before any browser test: a new site starts in maintenance mode (closed to the public until its
// Owner opens it), but the browser tests' site never has an Owner, so switch maintenance mode off
// here, as the Owner would after setup. The other tests depend on this one (playwright.config.ts).
import { test as setup, expect } from '@playwright/test'

setup('switch maintenance mode off', async ({ playwright }) => {
  const actor = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), grants: [{ ability: 'core.modules.manage', via: 'test' }, { ability: 'core.settings.manage', via: 'test' }] }
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
  const response = await api.put('/api/core/modules/maintenance', { data: { on: false } })
  expect(response.status(), await response.text()).toBe(200)
  // Each shard starts from an empty site, so no file may rely on another having set the time zone.
  const zone = await api.put('/api/core/settings', { data: { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }], confirm: true } })
  expect(zone.status(), await zone.text()).toBe(200)
  await api.dispose()
})
