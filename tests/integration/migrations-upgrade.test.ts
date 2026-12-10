// Every migration applied to a database that already holds rows (K-UPGRADE): each table is filled
// before the next migration runs, through the kit's own runner on a second local D1 with foreign
// keys enforced as D1 enforces them. A rebuild that drops rows or orphans a reference fails here.
import { describe, expect, it } from 'vitest'
import { migrations, release } from '#test-registry'
import { applyMigrations, installMigrations, type Migration } from '#kit/migrations'
import { env, inContext } from './helpers'
import { rowCounts, seedTables } from './seed-tables'

const db = (env as unknown as { UPGRADE_DB: D1Database }).UPGRADE_DB
const ORDER = { upstream: 0, fixtures: 1, site: 2 }
const inOrder: Migration[] = [...migrations].sort((a, b) => ORDER[a.owner] - ORDER[b.owner] || a.name.localeCompare(b.name))

// Migrations that remove rows on purpose, by migration and table, with the reason. Adding rows is fine.
const MOVES: Record<string, Record<string, string>> = {}

// Migrations that rebuild a table other tables refer to. D1 cannot switch foreign keys off, so the
// rebuild's DROP fails once a child row exists; these ran while their children were empty everywhere,
// and the children stay empty here until they have run. Never add to this list: rebuild children too.
const RAN_BEFORE_CHILDREN: Record<string, string[]> = {
  'upstream/20261129025012_invoicing-bills': ['invoicing_allocations', 'invoicing_lines', 'invoicing_reminders'],
}

// Ruling 20 lifts the append-only triggers on two invoice children for one rebuild (decision 0010's exception).
const LIFTED = 'upstream/20261210011649_relax-invoice-tax-check'
const PARKED = ['invoicing_lines', 'invoicing_allocations', 'invoicing_reminders']
const RESTORED = ['invoicing_allocations', 'invoicing_reminders']

async function parkedIds(): Promise<Record<string, string[]>> {
  const ids: Record<string, string[]> = {}
  for (const table of PARKED) ids[table] = (await db.prepare(`SELECT id FROM ${table} ORDER BY id`).all<{ id: string }>()).results.map(r => r.id)
  return ids
}

async function refused(statement: string): Promise<boolean> {
  try {
    await db.prepare(statement).run()
    return false
  }
  catch (error) {
    return /append-only/.test(String(error))
  }
}

async function liftedProblems(before: Record<string, string[]>): Promise<string[]> {
  const problems: string[] = []
  const after = await parkedIds()
  for (const table of PARKED) {
    if (!before[table]?.length) problems.push(`${LIFTED}: ${table} had no rows to carry through`)
    if (JSON.stringify(after[table]) !== JSON.stringify(before[table])) problems.push(`${LIFTED}: ${table} ids changed`)
  }
  const triggers = new Set((await db.prepare('SELECT name FROM sqlite_master WHERE type = \'trigger\'').all<{ name: string }>()).results.map(r => r.name))
  for (const table of RESTORED) {
    for (const kind of ['update', 'delete']) if (!triggers.has(`${table}_append_only_${kind}`)) problems.push(`${LIFTED}: ${table}_append_only_${kind} is missing`)
    const id = before[table]?.[0]
    if (!await refused(`UPDATE ${table} SET created_at = created_at + 1 WHERE id = '${id}'`)) problems.push(`${LIFTED}: ${table} took an update`)
    if (!await refused(`DELETE FROM ${table} WHERE id = '${id}'`)) problems.push(`${LIFTED}: ${table} took a delete`)
  }
  return problems
}

async function applyThrough(index: number): Promise<void> {
  installMigrations(inOrder.slice(0, index + 1), release)
  try {
    await inContext(() => applyMigrations(db))
  }
  finally {
    installMigrations(migrations, release)
  }
}

describe('migrations applied to a populated database', () => {
  it('keeps every row and every reference through each migration in turn', async () => {
    const problems: string[] = []
    for (const [index, m] of inOrder.entries()) {
      const name = `${m.owner}/${m.name}`
      const before = await rowCounts(db)
      const ids = name === LIFTED ? await parkedIds() : undefined
      await applyThrough(index)
      const after = await rowCounts(db)
      if (ids) problems.push(...await liftedProblems(ids))
      for (const [table, n] of before) {
        const now = after.get(table)
        if (now !== undefined && now < n && !MOVES[name]?.[table]) problems.push(`${name}: ${table} had ${n} rows and now has ${now}`)
      }
      const orphans = (await db.prepare('PRAGMA foreign_key_check').all<{ table: string, parent: string }>()).results
      for (const o of orphans) problems.push(`${name}: ${o.table} refers to a missing ${o.parent} row`)
      const held = new Set(inOrder.slice(index + 1).flatMap(later => RAN_BEFORE_CHILDREN[`${later.owner}/${later.name}`] ?? []))
      const seeded = await seedTables(db, { skip: held })
      for (const e of seeded.empty) problems.push(`${name}: could not fill ${e.table} (${e.why})`)
      if (problems.length) break
    }
    expect(problems).toEqual([])
  }, 600_000) // not-policy: a test runner limit, for every migration in turn
})
