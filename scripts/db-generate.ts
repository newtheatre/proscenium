// bun run db:generate -- --name <what> [--owner upstream|site|fixtures] [--hints '<json>']
// --hints answers Drizzle Kit's rename-or-create questions, which it asks when a column appears with no terminal to ask in.
// Writes a migration from a schema change with Drizzle Kit, then adds the triggers the registry
// asks for: append-only tables refuse updates and deletes except erasure, and core_guard aborts a
// unit of work whose expectation fails. A migration that would rebuild an append-only table is
// refused, because a rebuild cannot keep the rows' history intact.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { loadRegistry, ROOTS, FIXTURES, LoadError, type Owner } from './lib/load.ts'
import { bundleSchema, drizzleKit } from './lib/drizzle.ts'
import { JOURNALS } from './lib/write.ts'
import { ROOT, KIT } from './lib/paths.ts'
import { jiti } from './lib/load.ts'
import { findListSources, indexChanges, journalIndexes, wantedIndexes } from './lib/lists.ts'
import type { TableMeta } from '../layers/core/kit/db.ts'

/** The unit of work's guard: a passing expectation is ignored, a failing one aborts the batch. */
export const GUARD_TRIGGER = "CREATE TRIGGER `core_guard_check` BEFORE INSERT ON `core_guard` BEGIN SELECT CASE WHEN NEW.ok = 1 THEN RAISE(IGNORE) ELSE RAISE(ABORT, 'guard:' || coalesce(NEW.code, '')) END; END;"

/** The last CREATE TRIGGER each trigger has in the journal, as written. */
function journalTriggers(dir: string): Map<string, string> {
  const made = new Map<string, string>()
  if (!existsSync(dir)) return made
  for (const folder of readdirSync(dir).sort()) {
    const file = join(dir, folder, 'migration.sql')
    if (!existsSync(file)) continue
    for (const m of readFileSync(file, 'utf8').matchAll(/^CREATE TRIGGER `([^`]+)`.*$/gm)) made.set(m[1]!, m[0])
  }
  return made
}

const { values } = parseArgs({ args: Bun.argv.slice(2), options: { name: { type: 'string' }, owner: { type: 'string', default: 'upstream' }, hints: { type: 'string' } }, allowPositionals: true })
const owner = values.owner as Owner
if (!values.name || !/^[a-z0-9-]+$/.test(values.name)) {
  console.error('Give the migration a name: bun run db:generate -- --name add-orders')
  process.exit(1)
}
if (!(owner in JOURNALS)) {
  console.error('--owner is upstream, site or fixtures')
  process.exit(1)
}

try {
  const { modules, registry } = await loadRegistry(owner === 'fixtures' ? [...ROOTS, FIXTURES] : ROOTS)
  const out = join(ROOT, JOURNALS[owner])
  const before = new Set(existsSync(out) ? readdirSync(out) : [])
  const schema = await bundleSchema(modules, owner)
  const run = drizzleKit(['generate', '--dialect', 'sqlite', '--schema', schema, '--out', JOURNALS[owner], '--name', values.name, ...(values.hints ? ['--hints', values.hints] : [])])
  process.stdout.write(run.output)
  if (run.status !== 0) process.exit(run.status)
  // Search indexes (Foundations part 4, "Lists", S1): Drizzle Kit cannot write a virtual table or a
  // trigger, so the generator adds them from the list sources' search fields.
  const wanted = await wantedIndexes(await findListSources(modules), owner)
  const changes = indexChanges(wanted, await journalIndexes(owner))
  const { appendOnlyTriggers, withoutRowidSql } = await jiti.import<typeof import('../layers/core/kit/db.ts')>(join(KIT, 'db.ts'))
  const tables = registry.tables as Map<string, { meta: TableMeta, module: string }>
  const owned = (module: string) => modules.find(m => m.manifest.id === module)?.found.owner === owner
  // An append-only table whose triggers now read differently (a new sweep floor) has them made again.
  const made = journalTriggers(out)
  const stale = new Set([...tables].filter(([, { meta, module }]) => meta.options.appendOnly && owned(module)
    && appendOnlyTriggers(meta).some(t => made.has(t.name) && made.get(t.name) !== t.sql)).map(([name]) => name))
  let created = readdirSync(out).filter(name => !before.has(name))
  if (!created.length && (changes.length || stale.size)) {
    const custom = drizzleKit(['generate', '--custom', '--dialect', 'sqlite', '--schema', schema, '--out', JOURNALS[owner], '--name', values.name, ...(values.hints ? ['--hints', values.hints] : [])])
    if (custom.status !== 0) {
      process.stdout.write(custom.output)
      process.exit(custom.status)
    }
    created = readdirSync(out).filter(name => !before.has(name))
  }
  const { searchIndexStatements, dropSearchIndexStatements, searchIndexMarker } = await jiti.import<any>(join(KIT, 'search.ts'))
  for (const folder of created) {
    const file = join(out, folder, 'migration.sql')
    let sql = readFileSync(file, 'utf8')
    if (sql.split('\n').every(line => !line.trim() || line.trim().startsWith('--'))) sql = '' // a custom migration's placeholder comment
    // Drizzle Kit cannot write WITHOUT ROWID (R3-23), so it is added to every statement making such a table.
    const rowless = [...tables].filter(([, { meta, module }]) => meta.options.withoutRowid && owned(module)).map(([name]) => name)
    const marked = withoutRowidSql(sql, rowless)
    if (marked !== sql) {
      sql = marked
      writeFileSync(file, sql)
    }
    const extra: string[] = []
    for (const [name, { meta, module }] of tables) {
      if (!owned(module)) continue
      if (meta.options.appendOnly && new RegExp(`\`__new_${name}\``).test(sql)) {
        rmSync(join(out, folder), { recursive: true })
        console.error(`✗ This change would rebuild the append-only table ${name}, which cannot keep its history. Add a nullable column instead.`)
        process.exit(1)
      }
      const touched = new RegExp(`CREATE TABLE \`${name}\`|ALTER TABLE \`${name}\` ADD`).test(sql)
      if (meta.options.appendOnly && (touched || stale.has(name))) {
        for (const trigger of appendOnlyTriggers(meta)) extra.push(`DROP TRIGGER IF EXISTS \`${trigger.name}\`;`, trigger.sql)
      }
      if (name === 'core_guard' && /CREATE TABLE `core_guard`/.test(sql)) extra.push(GUARD_TRIGGER)
    }
    // A searched table that Drizzle Kit rebuilds loses its triggers and its rows' rowids, so its
    // index is made again in the same migration.
    const remake = new Map(changes.map(c => [c.table, c.columns]))
    for (const [table, columns] of wanted) if (new RegExp(`\`__new_${table}\``).test(sql)) remake.set(table, columns)
    for (const [table, columns] of remake) {
      const statements: string[] = columns ? searchIndexStatements(table, columns) : dropSearchIndexStatements(table)
      statements[0] = `${searchIndexMarker(table, columns)}\n${statements[0]}`
      extra.push(...statements)
    }
    if (extra.length) {
      sql = sql.trim() ? `${sql.trimEnd()}\n--> statement-breakpoint\n${extra.join('\n--> statement-breakpoint\n')}\n` : `${extra.join('\n--> statement-breakpoint\n')}\n`
      writeFileSync(file, sql)
    }
    console.log(`Wrote ${JOURNALS[owner]}/${folder}/migration.sql${extra.length ? ` with ${extra.length} added statement${extra.length === 1 ? '' : 's'}` : ''}.`)
  }
}
catch (error) {
  if (error instanceof LoadError) {
    console.error(`✗ ${error.message}`)
    process.exit(1)
  }
  throw error
}
