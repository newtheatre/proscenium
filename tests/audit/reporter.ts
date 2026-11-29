// The audit ratchet (U10). Every route, job, listener and task the integration tests run must leave
// an audit entry naming a record with each change, unless audit-baseline.json lists it. The list may
// only shrink: a listed source seen with every change audited must be taken off.
import { readFileSync, writeFileSync } from 'node:fs'
import type { Reporter, TestModule } from 'vitest/node'

const FILE = 'audit-baseline.json'
type Seen = Record<string, { units: number, bare: number }>

export interface Baseline { bare: string[] }

export function readBaseline(): Baseline {
  return JSON.parse(readFileSync(FILE, 'utf8')) as Baseline
}

/** What the run saw, merged over files, against the baseline: what is new and what may come off. */
export function judge(seen: Seen, baseline: Baseline): { added: string[], stale: string[] } {
  const listed = new Set(baseline.bare)
  const added = Object.entries(seen).filter(([source, s]) => s.bare > 0 && !listed.has(source)).map(([source]) => source).sort()
  const stale = baseline.bare.filter(source => seen[source] && seen[source]!.bare === 0)
  return { added, stale }
}

export function merge(files: Seen[]): Seen {
  const out: Seen = {}
  for (const file of files) {
    for (const [source, s] of Object.entries(file)) {
      const into = out[source] ??= { units: 0, bare: 0 }
      into.units += s.units
      into.bare += s.bare
    }
  }
  return out
}

export default class AuditReporter implements Reporter {
  onTestRunEnd(modules: ReadonlyArray<TestModule>) {
    const files = modules.map(m => (m.meta() as { audit?: Seen }).audit).filter((s): s is Seen => !!s)
    if (!files.length) return
    const seen = merge(files)
    const baseline = readBaseline()
    const { added, stale } = judge(seen, baseline)
    if (process.env.AUDIT_BASELINE === 'write') {
      const bare = [...new Set([...baseline.bare.filter(s => !stale.includes(s)), ...added])].sort()
      writeFileSync(FILE, `${JSON.stringify({ ...baseline, bare }, null, 2)}\n`)
      console.log(`\naudit-baseline.json: ${added.length} added, ${stale.length} taken off, ${bare.length} listed.`)
      const unseen = bare.filter(source => !seen[source])
      if (unseen.length) console.log(`Listed but not seen in this run: ${unseen.join(', ')}`)
      return
    }
    const covered = Object.values(seen).filter(s => s.bare === 0).length
    console.log(`\nAudit: ${Object.keys(seen).length} sources changed something, ${covered} audited every change, ${baseline.bare.length} listed in ${FILE}.`)
    // A listed source this run never saw: untested here, or writing only bookkeeping now, so it may come off.
    const unseen = baseline.bare.filter(source => !seen[source])
    if (unseen.length) console.log(`Listed but not seen in this run: ${unseen.join(', ')}`)
    if (added.length) console.log(`\n✗ These change something with no audit entry naming a record. Add unit.audit({ action, record }) where the change is made:\n${added.map(s => `    ${s}`).join('\n')}\n  As JSON: ${JSON.stringify(added)}`)
    if (stale.length) console.log(`\n✗ These now audit every change; take them off ${FILE}:\n${stale.map(s => `    ${s}`).join('\n')}`)
    if (added.length || stale.length) process.exitCode = 1
  }
}
