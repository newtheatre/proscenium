// Fills every table of a database with a few rows that pass its constraints, for the upgrade test.
// Values come from the table's own defaults, foreign keys and CHECK expressions; SQLite itself says
// which combination passes, so a new table needs no fixture unless a trigger refuses the insert.

type Literal = string

interface Column { name: string, type: string, notnull: number, dflt_value: string | null, pk: number, hidden: number }
interface Reference { table: string, from: string, to: string | null }
interface Check { expr: string, columns: string[] }
interface Shape { name: string, columns: Column[], references: Reference[], checks: Check[], sql: string }

export interface Seeded { added: number, empty: { table: string, why: string }[] }

const ROWS = 2 // not-policy: enough to show a rebuild keeping rows and a unique index meeting two
const COMBINATIONS = 2000 // not-policy: a search bound, so a hopeless CHECK gives up quickly
const COMPOUND = 200 // not-policy: rows in one VALUES list, to keep each statement small
const LETTERS = 'abcdefgh'

const quote = (id: string) => `"${id.replaceAll('"', '""')}"`
const text = (v: string): Literal => `'${v.replaceAll('\'', '\'\'')}'`
const value = (v: unknown): Literal => v === null ? 'NULL' : typeof v === 'number' ? String(v) : text(String(v))

// core_guard's trigger refuses or discards every row: it exists to stop a unit, never to hold data.
const NEVER_HOLDS = new Set(['core_guard'])

/** Tables with data of their own: not ledgers, search indexes or their shadow tables. */
async function tablesOf(db: D1Database): Promise<{ name: string, sql: string }[]> {
  const all = (await db.prepare('SELECT name, sql FROM sqlite_master WHERE type = \'table\' ORDER BY name').all<{ name: string, sql: string }>()).results
  const virtual = all.filter(t => /^CREATE VIRTUAL TABLE/i.test(t.sql ?? '')).map(t => t.name)
  return all.filter(t => !/^(sqlite_|_cf_|d1_)/.test(t.name) && t.name !== 'core_migrations' && !NEVER_HOLDS.has(t.name)
    && !virtual.includes(t.name) && !virtual.some(v => t.name.startsWith(`${v}_`)))
}

/** Each CHECK's text, with the parentheses balanced and quoted strings skipped. */
function checksOf(sql: string, columns: string[]): Check[] {
  const found: Check[] = []
  const re = /\bCHECK\s*\(/gi
  for (let m = re.exec(sql); m; m = re.exec(sql)) {
    let depth = 1
    let i = re.lastIndex
    let quoted = false
    for (; i < sql.length && depth; i++) {
      const ch = sql[i]
      if (ch === '\'') quoted = !quoted
      else if (!quoted && ch === '(') depth++
      else if (!quoted && ch === ')') depth--
    }
    const expr = sql.slice(re.lastIndex, i - 1)
    const words = new Set(expr.replace(/'[^']*'/g, '').match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [])
    found.push({ expr, columns: columns.filter(c => words.has(c)) })
  }
  return found
}

async function shapeOf(db: D1Database, table: { name: string, sql: string }): Promise<Shape> {
  const columns = (await db.prepare(`PRAGMA table_xinfo(${quote(table.name)})`).all<Column>()).results.filter(c => !c.hidden)
  const references = (await db.prepare(`PRAGMA foreign_key_list(${quote(table.name)})`).all<Reference>()).results
  return { name: table.name, sql: table.sql, columns, references, checks: checksOf(table.sql, columns.map(c => c.name)) }
}

/** The literals a CHECK compares a column with: IN lists, equalities and LIKE prefixes. */
function namedValues(shape: Shape, column: string): Literal[] {
  const col = `["\`]?${column}["\`]?`
  const out: Literal[] = []
  for (const { expr } of shape.checks) {
    for (const m of expr.matchAll(new RegExp(`(?<!NOT\\s)${col}\\s+IN\\s*\\(([^)]*)\\)`, 'gi'))) out.push(...(m[1]!.match(/'(?:[^']|'')*'|-?\d+(?:\.\d+)?/g) ?? []))
    for (const m of expr.matchAll(new RegExp(`${col}\\s*(?:=|<>|!=)\\s*('(?:[^']|'')*'|-?\\d+)`, 'gi'))) out.push(m[1]!)
    for (const m of expr.matchAll(new RegExp(`${col}\\s+LIKE\\s+'([^'%_]*)[%_]`, 'gi'))) out.push(text(`${m[1]}x`))
  }
  return [...new Set(out)]
}

function generic(column: Column, row: number): Literal[] {
  const type = column.type.toUpperCase()
  const letter = LETTERS[row % LETTERS.length]!
  if (/INT|BOOL|NUM|REAL|FLOA|DOUB/.test(type)) return [String(row + 1), '0', '1', '2', String(1_764_460_800_000 + row * 1000), '100', '-1']
  if (/BLOB/.test(type)) return [`x'0${row}'`]
  return [
    text(`sample${letter}`), text(`2026-11-2${row + 1}`), text(`2026-12-2${row + 1}`), text(`1${row}:00`), text(`2${row}:30`), text(`#a1b2c${row}`), text(`https://example.org/${letter}`),
    text(`S${letter.toUpperCase()}`), '\'{}\'', '\'[]\'', text(`["${letter}"]`), '\'[1,2]\'', text(`${letter}@example.org`), String(row + 1),
  ]
}

async function referenced(db: D1Database, ref: Reference): Promise<Literal[]> {
  const target = ref.to ?? 'rowid'
  const rows = (await db.prepare(`SELECT DISTINCT ${quote(target)} AS v FROM ${quote(ref.table)} WHERE ${quote(target)} IS NOT NULL LIMIT 4`).all<{ v: unknown }>()).results
  return rows.map(r => value(r.v))
}

/** Every column's candidates, best first: a pinned value, a parent's key, the default, NULL, then the rest. */
async function candidatesOf(db: D1Database, shape: Shape, row: number, pinned: Record<string, Literal>): Promise<Map<string, Literal[]> | string> {
  const out = new Map<string, Literal[]>()
  const rowid = shape.columns.filter(c => c.pk).length === 1 && shape.columns.some(c => c.pk && /^INTEGER$/i.test(c.type))
  for (const c of shape.columns) {
    const ref = shape.references.find(r => r.from === c.name)
    const list: Literal[] = []
    if (pinned[c.name] !== undefined) list.push(pinned[c.name]!)
    if (ref) {
      const keys = await referenced(db, ref)
      if (!keys.length && c.notnull) return `its parent ${ref.table} has no rows`
      list.push(...keys.slice(row % Math.max(keys.length, 1)), ...keys)
    }
    if (c.pk && rowid) list.push('NULL')
    if (c.dflt_value !== null) list.push(c.dflt_value)
    if (!c.notnull && !c.pk) list.push('NULL')
    if (!ref) list.push(...namedValues(shape, c.name), ...generic(c, row))
    out.set(c.name, [...new Set(list)])
  }
  return out
}

const valuesRow = (shape: Shape, row: Map<string, Literal>, n: number) => `(${n}, ${shape.columns.map(c => row.get(c.name)).join(', ')})`
const failures = (checks: Check[]) => checks.length ? checks.map(c => `(coalesce((${c.expr}), 1) = 0)`).join(' + ') : '0'

/**
 * The row among these that fails fewest checks, and how many it fails. A value a check cannot read
 * (text where JSON is wanted) fails the whole statement, so a failing slice is halved until it stands alone.
 */
async function best(db: D1Database, shape: Shape, rows: Map<string, Literal>[], offset = 0): Promise<{ n: number, bad: number }> {
  const names = ['__n', ...shape.columns.map(c => c.name)].map(quote).join(', ')
  let found = { n: -1, bad: Infinity }
  for (let start = 0; start < rows.length; start += COMPOUND) {
    const slice = rows.slice(start, start + COMPOUND)
    const values = slice.map((r, i) => valuesRow(shape, r, offset + start + i)).join(', ')
    let hit: { n: number, bad: number } | null
    try {
      hit = await db.prepare(`WITH t(${names}) AS (VALUES ${values}) SELECT "__n" AS n, ${failures(shape.checks)} AS bad FROM t ORDER BY bad, "__n" LIMIT 1`).first<{ n: number, bad: number }>()
    }
    catch {
      if (slice.length === 1) continue
      const half = Math.ceil(slice.length / 2)
      const a = await best(db, shape, slice.slice(0, half), offset + start)
      const b = await best(db, shape, slice.slice(half), offset + start + half)
      hit = b.bad < a.bad ? b : a
    }
    if (hit && hit.bad < found.bad) found = hit
    if (found.bad === 0) break
  }
  return found
}

const moves = (row: Map<string, Literal>, cols: string[], candidates: Map<string, Literal[]>) =>
  cols.reduce((rows, col) => rows.flatMap(r => candidates.get(col)!.map(v => new Map(r).set(col, v))), [row])

/** The checks this row fails; all of them where a value cannot be read. */
async function failing(db: D1Database, shape: Shape, row: Map<string, Literal>): Promise<Check[]> {
  const names = shape.columns.map(c => quote(c.name)).join(', ')
  const each = shape.checks.map((c, i) => `(coalesce((${c.expr}), 1) = 0) AS "f${i}"`).join(', ')
  const hit = await db.prepare(`WITH t(${names}) AS (VALUES (${shape.columns.map(c => row.get(c.name)).join(', ')})) SELECT ${each} FROM t`).first<Record<string, number>>().catch(() => null)
  return shape.checks.filter((_, i) => !hit || hit[`f${i}`])
}

/** Changes one column at a time, then two of a failing check's together, towards a row every check passes. */
async function solve(db: D1Database, shape: Shape, start: Map<string, Literal>, candidates: Map<string, Literal[]>): Promise<Map<string, Literal> | null> {
  let row = start
  let bad = (await best(db, shape, [row])).bad
  for (let sweep = 0; bad > 0 && sweep < 12; sweep++) {
    const cols = shape.checks.flatMap(c => c.columns).filter((c, i, all) => all.indexOf(c) === i)
    const single = cols.flatMap(c => moves(row, [c], candidates))
    let hit = await best(db, shape, single)
    let tries = single
    if (hit.bad >= bad) {
      const near = (await failing(db, shape, row)).flatMap(c => c.columns)
      const stuck = shape.checks.filter(c => c.columns.some(x => near.includes(x))).flatMap(c => c.columns).filter((c, i, all) => all.indexOf(c) === i)
      tries = stuck.flatMap((a, i) => stuck.slice(i + 1).flatMap(b => moves(row, [a, b], candidates))).slice(0, COMBINATIONS)
      hit = await best(db, shape, tries)
    }
    if (hit.bad >= bad) return null
    row = tries[hit.n]!
    bad = hit.bad
  }
  return bad === 0 ? row : null
}

/**
 * Inserts the row. A table whose insert trigger wants a life cycle the seeder cannot walk (a sale
 * paid before its refund) takes the row with those triggers lifted for the one batch.
 */
async function insert(db: D1Database, table: string, sql: string): Promise<void> {
  try {
    await db.prepare(sql).run()
  }
  catch (e) {
    if (!/SQLITE_CONSTRAINT_TRIGGER/.test((e as Error).message)) throw e
    const triggers = (await db.prepare('SELECT name, sql FROM sqlite_master WHERE type = \'trigger\' AND tbl_name = ? AND sql LIKE \'%BEFORE INSERT%\'').bind(table).all<{ name: string, sql: string }>()).results
    await db.batch([...triggers.map(t => db.prepare(`DROP TRIGGER ${quote(t.name)}`)), db.prepare(sql), ...triggers.map(t => db.prepare(t.sql))])
  }
}

/** Adds one row; a unique clash moves the named columns to their next candidate and tries again. */
async function addRow(db: D1Database, shape: Shape, n: number, pinned: Record<string, Literal>): Promise<string | null> {
  const candidates = await candidatesOf(db, shape, n, pinned)
  if (typeof candidates === 'string') return candidates
  let row = new Map([...candidates].map(([c, list]) => [c, list[0]!]))
  let why = 'no values pass its checks'
  for (let attempt = 0; attempt < 8; attempt++) {
    // A row with its optional references set says more; failing that, try them empty.
    const solved = await solve(db, shape, row, candidates) ?? await solve(db, shape, new Map([...row].map(([c, v]) => [c, candidates.get(c)!.includes('NULL') ? 'NULL' : v])), candidates)
    if (!solved) return why
    const names = shape.columns.map(c => c.name)
    try {
      await insert(db, shape.name, `INSERT INTO ${quote(shape.name)} (${names.map(quote).join(', ')}) VALUES (${names.map(c => solved.get(c)).join(', ')})`)
      return null
    }
    catch (e) {
      why = (e as Error).message
      const clash = /UNIQUE constraint failed: ([^:]+)/.exec(why)
      if (!clash) return why
      row = new Map(solved)
      for (const col of clash[1]!.split(',').map(s => s.trim().split('.').pop()!)) {
        const list = candidates.get(col)
        if (!list) continue
        list.push(list.shift()!)
        row.set(col, list[0]!)
      }
    }
  }
  return why
}

export interface SeedOptions {
  /** Values a table needs that its own declaration cannot say, by table and column. */
  pinned?: Record<string, Record<string, Literal>>
  /** Tables left as they are. */
  skip?: Set<string>
}

/** Brings every table up to two rows. A table whose parent is still empty waits for the next pass. */
export async function seedTables(db: D1Database, options: SeedOptions = {}): Promise<Seeded> {
  const pinned = options.pinned ?? {}
  const counts = await rowCounts(db)
  const needy = (await tablesOf(db)).filter(t => !options.skip?.has(t.name) && counts.get(t.name)! < ROWS)
  const shapes = await Promise.all(needy.map(t => shapeOf(db, t)))
  const why = new Map<string, string>()
  let added = 0
  for (let pass = 0, grew = true; grew && pass < 6; pass++) {
    grew = false
    for (const shape of shapes) {
      for (let n = counts.get(shape.name)!; n < ROWS; n++) {
        const failed = await addRow(db, shape, n, pinned[shape.name] ?? {})
        if (failed) {
          why.set(shape.name, failed)
          break
        }
        why.delete(shape.name)
        counts.set(shape.name, n + 1)
        added++
        grew = true
      }
    }
  }
  // A trigger on another table may have filled one meanwhile, so the answer is read afresh.
  const final = await rowCounts(db)
  const empty = shapes.filter(s => !final.get(s.name)).map(s => ({ table: s.name, why: why.get(s.name) ?? 'unknown' }))
  return { added, empty }
}

/** Every data table's row count, read in one batch. */
export async function rowCounts(db: D1Database): Promise<Map<string, number>> {
  const names = (await tablesOf(db)).map(t => t.name)
  if (!names.length) return new Map()
  const counts = await db.batch<{ n: number }>(names.map(n => db.prepare(`SELECT count(*) AS n FROM ${quote(n)}`)))
  return new Map(names.map((n, i) => [n, counts[i]!.results[0]!.n]))
}
