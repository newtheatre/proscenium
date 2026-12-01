// Runs before each integration test file: installs the test registry (core plus the fixture
// modules), applies migrations through the kit's own runner, switches the fixtures on, and replaces
// the queues with a recorder so a test decides when jobs run.
import { afterAll } from 'vitest'
import { env } from 'cloudflare:workers'
import { registry, migrations, release } from '#test-registry'
import { installRegistry } from '#kit/registry'
import { installMigrations } from '#kit/migrations'
import { setAccessProvider } from '#kit/access'
import { setDispatcher } from '#kit/dispatch'
import { runInContext, SYSTEM, type KitEnv } from '#kit/context'
import { saveKey, sent, modulesKeptOff, testAccess } from './helpers'
import { credentialEntry } from '#kit/secrets'
import { auditSeen } from './audit-watch'
import { erasureScan } from './erasure-scan'
import { freshStart, migrate, reloadModules } from './fresh'

installRegistry(registry)
installMigrations(migrations, release)
setAccessProvider(testAccess)
setDispatcher(async (messages) => {
  sent.push(...messages)
})
await freshStart()
await migrate(env.DB)
await env.DB.batch(['seats', 'notify'].map(id => env.DB.prepare('INSERT INTO core_modules (module_id, enabled) VALUES (?, 1) ON CONFLICT (module_id) DO UPDATE SET enabled = 1').bind(id)))
// The soft-dependency run (M3): a module named in TEST_MODULES_OFF stays off, however a test switches it on.
const off = JSON.stringify(modulesKeptOff())
if (off !== '[]') await env.DB.batch(['INSERT', 'UPDATE OF enabled'].map(on => env.DB.prepare(`CREATE TRIGGER IF NOT EXISTS test_modules_off_${on.split(' ')[0]!.toLowerCase()} AFTER ${on} ON core_modules
  WHEN NEW.enabled = 1 AND NEW.module_id IN (SELECT value FROM json_each('${off}')) BEGIN UPDATE core_modules SET enabled = 0 WHERE module_id = NEW.module_id; END`)))
// Keys a theatre saves in the app: the challenge is on, and lists can be hashed, unless a test removes them.
await runInContext({ env: env as unknown as KitEnv, actor: SYSTEM, cache: {} }, async () => {
  for (const [name, value] of [['CORE_TURNSTILE_SECRET_KEY', 'test-turnstile-secret'], ['MEMBERSHIP_LIST_KEY', 'test-list-key-not-secret']]) {
    if (credentialEntry(name!)) await saveKey(name!, value!)
  }
})
// Next file evaluates every module afresh, as in its own runtime; the transformed code stays cached.
afterAll(() => { reloadModules() })
// The audit ratchet (U10): the file's unit records travel to tests/audit/reporter.ts in its metadata.
afterAll(async ({}, suite) => {
  (suite.meta as { audit?: unknown }).audit = await auditSeen()
  // The erasure scan: whatever this file erased is gone from every column (foundations test plan).
  const left = await erasureScan()
  if (left.length) throw new Error(`Erasure left personal data behind:\n${left.join('\n')}`)
})
