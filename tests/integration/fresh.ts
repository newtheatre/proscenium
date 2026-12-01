// One runtime serves many integration files (isolate: false; setup.ts reloads the modules), so each
// file empties the storage an earlier one left: tables, bucket, cache and rate-limit counters.
import { applyMigrations } from '#kit/migrations'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext } from './helpers'

type Storage = { DB: D1Database, UPGRADE_DB?: D1Database, FILES?: R2Bucket, CACHE?: KVNamespace }

async function emptyDatabase(db: D1Database): Promise<void> {
  const { results } = await db.prepare("SELECT type, name FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%'").all<{ type: string, name: string }>()
  if (!results.length) return
  // Views first, then tables; deferred keys let a parent go before its children in the one batch.
  const drops = [...results].sort((a, b) => Number(a.type === 'table') - Number(b.type === 'table'))
    .map(o => db.prepare(`DROP ${o.type === 'view' ? 'VIEW' : 'TABLE'} IF EXISTS "${o.name.replaceAll('"', '""')}"`))
  await db.batch([db.prepare('PRAGMA defer_foreign_keys = ON'), ...drops])
}

async function emptyBucket(bucket: R2Bucket): Promise<void> {
  let cursor: string | undefined
  do {
    const page = await bucket.list({ cursor })
    if (page.objects.length) await bucket.delete(page.objects.map(o => o.key))
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
}

async function emptyNamespace(kv: KVNamespace): Promise<void> {
  let cursor: string | undefined
  do {
    const page = await kv.list({ cursor })
    await Promise.all(page.keys.map(k => kv.delete(k.name)))
    cursor = page.list_complete ? undefined : page.cursor
  } while (cursor)
}

export async function freshStart(): Promise<void> {
  const storage = env as unknown as Storage
  // The counters' Durable Objects outlive a module reload, so move past every earlier file's.
  const files = (globalThis as { freshFiles?: number }).freshFiles = ((globalThis as { freshFiles?: number }).freshFiles ?? 0) + 1
  for (let i = 0; i < files; i++) resetRateLimits()
  await emptyDatabase(storage.DB)
  if (storage.UPGRADE_DB) await emptyDatabase(storage.UPGRADE_DB)
  if (storage.FILES) await emptyBucket(storage.FILES)
  if (storage.CACHE) await emptyNamespace(storage.CACHE)
}

interface Schema { tables: string[], rows: { table: string, columns: string[], values: unknown[] }[], later: string[], virtual: string[], options: { table: string, key: string, value: unknown }[] }

const SHADOW = /_(data|idx|content|docsize|config)$/

async function readSchema(db: D1Database): Promise<Schema> {
  const { results } = await db.prepare("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%' ORDER BY rowid").all<{ type: string, name: string, sql: string }>()
  const virtual = results.filter(o => /^CREATE VIRTUAL TABLE/i.test(o.sql)).map(o => o.name)
  const tables = results.filter(o => o.type === 'table' && !virtual.some(v => o.name.startsWith(`${v}_`) && SHADOW.test(o.name)))
  const rows: Schema['rows'] = []
  for (const t of tables.filter(o => !virtual.includes(o.name))) {
    const rowid = /WITHOUT ROWID/i.test(t.sql) ? '' : 'rowid AS "rowid", '
    for (const row of (await db.prepare(`SELECT ${rowid}* FROM "${t.name}"`).all<Record<string, unknown>>()).results) {
      rows.push({ table: t.name, columns: Object.keys(row), values: Object.values(row) })
    }
  }
  // An FTS5 table's options (secure-delete, say) live in its config shadow table.
  const options: Schema['options'] = []
  for (const v of virtual.filter(v => results.some(t => t.name === `${v}_config`))) {
    for (const o of (await db.prepare(`SELECT k, v FROM "${v}_config" WHERE k <> 'version'`).all<{ k: string, v: unknown }>()).results) options.push({ table: v, key: o.k, value: o.v })
  }
  const later = ['index', 'view', 'trigger'].flatMap(type => results.filter(o => o.type === type).map(o => o.sql))
  return { tables: tables.map(t => t.sql), rows, later, virtual, options }
}

// Kept on globalThis, which outlives the module reload between files.
const held = globalThis as { freshSchema?: Promise<Schema> }

/** The first file in a runtime applies every migration; later files replay the schema it left. */
export async function migrate(db: D1Database): Promise<void> {
  if (!held.freshSchema) {
    await inContext(() => applyMigrations(db))
    await (held.freshSchema = readSchema(db))
    return
  }
  const s = await held.freshSchema
  const quote = (name: string) => `"${name.replaceAll('"', '""')}"`
  await db.batch([
    db.prepare('PRAGMA defer_foreign_keys = ON'),
    ...s.tables.map(sql => db.prepare(sql)),
    ...s.rows.map(r => db.prepare(`INSERT INTO ${quote(r.table)} (${r.columns.map(quote).join(', ')}) VALUES (${r.columns.map(() => '?').join(', ')})`).bind(...r.values)),
    // Inlined: FTS5 refuses a bound number here, which D1 sends as a REAL.
    ...s.options.map(o => typeof o.value === 'number'
      ? db.prepare(`INSERT INTO ${quote(o.table)} (${quote(o.table)}, rank) VALUES (?, ${o.value})`).bind(o.key)
      : db.prepare(`INSERT INTO ${quote(o.table)} (${quote(o.table)}, rank) VALUES (?, ?)`).bind(o.key, o.value)),
    ...s.virtual.map(v => db.prepare(`INSERT INTO ${quote(v)} (${quote(v)}) VALUES ('rebuild')`)),
    ...s.later.map(sql => db.prepare(sql)),
  ])
}

type ModuleNode = { promise?: unknown, exports?: unknown, evaluated: boolean, importers: Set<string> }
// Packages keep no state a test depends on, and evaluating them again was most of each file's setup.
// Vitest's own modules, and the Worker entry: a Durable Object built from it breaks if its class changes.
const KEEP = [/\/node_modules\//, /\/vitest\/dist\//, /vitest-virtual-\w+\/dist/, /@vitest\/dist/, /^mock:/, /\/tests\/integration\/worker\.ts$/]

/** What vi.resetModules does, keeping the Worker entry and so the Durable Object classes it exports. */
export function reloadModules(): void {
  const state = (globalThis as { __vitest_worker__?: { evaluatedModules: { idToModuleMap: Map<string, ModuleNode> } } }).__vitest_worker__
  if (!state) throw new Error('reloadModules runs inside a Vitest worker')
  for (const [path, node] of state.evaluatedModules.idToModuleMap) {
    if (KEEP.some(re => re.test(path))) continue
    node.promise = undefined
    node.exports = undefined
    node.evaluated = false
    node.importers.clear()
  }
}
