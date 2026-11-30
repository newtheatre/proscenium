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
      await applyThrough(index)
      const after = await rowCounts(db)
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
