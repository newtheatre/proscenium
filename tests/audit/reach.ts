// The audit ratchet's blind spot (U10): it judges only what the integration tests run, so every
// changing route, job, listener and task no test reaches is listed in audit-baseline.json under
// `unreached`, and the list may only shrink. Reach is read from the merged coverage of the test run.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { findModules, ROOTS } from '../../scripts/lib/load.ts'
import { ROOT, rel } from '../../scripts/lib/paths.ts'

const FILE = 'audit-baseline.json'
const CHANGING_ROUTE = /\.(post|put|patch|delete)\.ts$/

interface Position { line: number, column: number }
interface Span { start: Position, end: Position }
export interface FileCoverage { statementMap: Record<string, Span>, s: Record<string, number> }

/** Every source file that may change something: changing routes, jobs, listeners and tasks. */
export function changingSources(): string[] {
  const out: string[] = []
  const walk = (dir: string): string[] => existsSync(join(ROOT, dir))
    ? (ts.sys.readDirectory(join(ROOT, dir), ['.ts'], ['**/*.d.ts']) as string[]).map(rel)
    : []
  for (const found of findModules(ROOTS.filter(r => r.owner === 'upstream'))) {
    out.push(...walk(`${found.root}/server/api`).filter(f => CHANGING_ROUTE.test(f)))
    out.push(...found.handlerFiles.filter(h => ['jobs', 'listeners', 'tasks'].includes(h.kind)).map(h => h.file))
  }
  return out.sort()
}

/** The lines of the handler a file's default export hands to its define call: its last function argument. */
export function handlerSpan(source: string): { from: number, to: number } | undefined {
  const file = ts.createSourceFile('handler.ts', source, ts.ScriptTarget.Latest, true)
  for (const statement of file.statements) {
    if (!ts.isExportAssignment(statement) || !ts.isCallExpression(statement.expression)) continue
    const handler = [...statement.expression.arguments].reverse().find(a => ts.isArrowFunction(a) || ts.isFunctionExpression(a))
    if (!handler) return undefined
    const line = (pos: number) => file.getLineAndCharacterOfPosition(pos).line + 1
    return { from: line(handler.getStart(file)), to: line(handler.getEnd()) }
  }
  return undefined
}

/** Whether any statement of the handler ran; with no handler found, any statement at all. */
export function reached(coverage: FileCoverage | undefined, span: { from: number, to: number } | undefined): boolean {
  if (!coverage) return false
  return Object.entries(coverage.statementMap).some(([id, at]) =>
    (coverage.s[id] ?? 0) > 0 && (!span || (at.start.line >= span.from && at.end.line <= span.to)))
}

export function judgeReach(unreached: string[], listed: string[]): { added: string[], stale: string[] } {
  const now = new Set(unreached)
  return { added: unreached.filter(f => !listed.includes(f)), stale: listed.filter(f => !now.has(f)) }
}

function main() {
  const coverageFile = process.argv[2] ?? 'coverage/coverage-final.json'
  if (!existsSync(coverageFile)) throw new Error(`${coverageFile} is missing: run the tests with --coverage first`)
  const coverage = new Map(Object.entries(JSON.parse(readFileSync(coverageFile, 'utf8')) as Record<string, FileCoverage>).map(([path, c]) => [rel(path), c]))
  const sources = changingSources()
  const unreached = sources.filter(f => !reached(coverage.get(f), handlerSpan(readFileSync(join(ROOT, f), 'utf8'))))
  const baseline = JSON.parse(readFileSync(FILE, 'utf8')) as { unreached?: string[] }
  const { added, stale } = judgeReach(unreached, baseline.unreached ?? [])
  if (process.env.AUDIT_BASELINE === 'write') {
    writeFileSync(FILE, `${JSON.stringify({ ...baseline, unreached }, null, 2)}\n`)
    console.log(`${FILE}: ${unreached.length} of ${sources.length} changing sources unreached.`)
    return
  }
  console.log(`Audit reach: ${sources.length - unreached.length} of ${sources.length} changing sources reached by a test, ${baseline.unreached?.length ?? 0} listed in ${FILE}.`)
  if (added.length) console.log(`\n✗ No test reaches these, so the audit ratchet cannot judge them. Add an integration test that runs each:\n${added.map(s => `    ${s}`).join('\n')}\n  As JSON: ${JSON.stringify(added)}`)
  if (stale.length) console.log(`\n✗ A test now reaches these (or they are gone); take them off ${FILE}'s unreached:\n${stale.map(s => `    ${s}`).join('\n')}`)
  if (added.length || stale.length) process.exitCode = 1
}

if (import.meta.main) main()
