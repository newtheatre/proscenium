// Counts the statements a piece of work sends to D1 and the rows D1 reads for them, so a test can
// hold a route's queries flat as its rows grow. Reads sent with raw() run once more to learn rows read.
import { env } from './helpers'

export interface Counted { sql: string, params: unknown[], rowsRead: number }
export interface Tally { statements: number, rowsRead: number, each: Counted[] }

const UNDER = Symbol('statement')
const READ = /^\s*(?:select|with)\b/i

type Meta = { rows_read?: number } | undefined
type Wrapped = D1PreparedStatement & { [UNDER]?: { statement: D1PreparedStatement, sql: string, params: unknown[] } }

function record(tally: Tally, sql: string, params: unknown[], meta: Meta): void {
  tally.statements++
  tally.rowsRead += meta?.rows_read ?? 0
  tally.each.push({ sql, params, rowsRead: meta?.rows_read ?? 0 })
}

function wrap(tally: Tally, statement: D1PreparedStatement, sql: string, params: unknown[] = []): D1PreparedStatement {
  const count = (meta: Meta) => record(tally, sql, params, meta)
  const wrapped = {
    [UNDER]: { statement, sql, params },
    bind: (...values: unknown[]) => wrap(tally, statement.bind(...values), sql, values),
    async all() {
      const result = await statement.all()
      count(result.meta)
      return result
    },
    async run() {
      const result = await statement.run()
      count(result.meta)
      return result
    },
    async first(column?: string) {
      const result = await statement.all<Record<string, unknown>>()
      count(result.meta)
      const row = result.results[0]
      if (row === undefined) return null
      return column === undefined ? row : (row[column] ?? null)
    },
    async raw(options?: { columnNames?: boolean }) {
      count(READ.test(sql) ? (await statement.all()).meta : undefined)
      return statement.raw(options as { columnNames: true })
    },
  }
  return wrapped as unknown as D1PreparedStatement
}

/** Runs `fn` with every D1 statement counted, batches included. */
export async function tally<T>(fn: () => Promise<T>): Promise<{ result: T, tally: Tally }> {
  const db = env.DB as D1Database & Record<string, unknown>
  const prepare = db.prepare.bind(db)
  const batch = db.batch.bind(db)
  const counted: Tally = { statements: 0, rowsRead: 0, each: [] }
  db.prepare = (sql: string) => wrap(counted, prepare(sql), sql)
  db.batch = async <R>(statements: D1PreparedStatement[]) => {
    const inner = statements.map(s => (s as Wrapped)[UNDER])
    const results = await batch<R>(statements.map((s, i) => inner[i]?.statement ?? s))
    for (const [i, result] of results.entries()) record(counted, inner[i]?.sql ?? '?', inner[i]?.params ?? [], result.meta as Meta)
    return results
  }
  try {
    return { result: await fn(), tally: counted }
  }
  finally {
    delete db.prepare
    delete db.batch
  }
}

/** SQLite's plan for each read a tally counted, one line per step, for a test that an index is used. */
export async function plansOf(counted: Tally): Promise<string[]> {
  const steps: string[] = []
  for (const e of counted.each.filter(e => READ.test(e.sql))) {
    const plan = await env.DB.prepare(`EXPLAIN QUERY PLAN ${e.sql}`).bind(...e.params).all<{ detail: string }>()
    steps.push(...plan.results.map(p => p.detail))
  }
  return steps
}
