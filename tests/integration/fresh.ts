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

interface Schema { tables: string[], rows: { table: string, columns: string[], values: unknown[] }[], later: string[], virtual: string[] }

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
  const later = ['index', 'view', 'trigger'].flatMap(type => results.filter(o => o.type === type).map(o => o.sql))
  return { tables: tables.map(t => t.sql), rows, later, virtual }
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
    ...s.virtual.map(v => db.prepare(`INSERT INTO ${quote(v)} (${quote(v)}) VALUES ('rebuild')`)),
    ...s.later.map(sql => db.prepare(sql)),
  ])
}
