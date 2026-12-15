// Every change goes through the unit of work, which records it (U10). A write sent straight to the
// database leaves no trace, so each one names why it may: `// outside-unit: why` on its line.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, rel } from '../lib/paths.ts'
import type { Loaded } from '../lib/load.ts'
import { walk } from './source.ts'
import { allRoutes } from './routes.ts'
import type { Registry } from '../../layers/core/kit/registry.ts'

// The unit of work and the read helpers are the kit's own way to the database.
const THE_WAY = new Set(['layers/core/kit/unit.ts', 'layers/core/kit/database.ts'])
const LITERAL_WRITE = /(\.prepare|\ball|\bfirst)(<[^>]*>)?\(\s*['"`]\s*(INSERT|UPDATE|DELETE|REPLACE)\b/i
const BUILT_SQL = /(\bDB|\bdb|\))\.prepare\(\s*(?!['"`]\s*(SELECT|WITH|PRAGMA)\b)/i
const RUN_RAW = /\b(DB|db)\.exec\(/

/** Lines (1-based) that write to the database outside the unit of work without saying why. */
export function outsideUnitWrites(source: string): number[] {
  return source.split('\n').flatMap((line, i) => {
    if (/^\s*(\/\/|\*)/.test(line) || /\/\/ outside-unit: \S/.test(line)) return []
    return LITERAL_WRITE.test(line) || BUILT_SQL.test(line) || RUN_RAW.test(line) ? [i + 1] : []
  })
}

export function checkOutsideUnitWrites(modules: Loaded[]): string[] {
  const problems: string[] = []
  for (const m of modules) {
    for (const file of walk(join(ROOT, m.found.root), ['.ts']).filter(f => !f.includes('/tests/'))) {
      if (THE_WAY.has(rel(file))) continue
      for (const line of outsideUnitWrites(readFileSync(file, 'utf8')))
        problems.push(`${rel(file)}:${line}: writes to the database outside the unit of work, so the change leaves no audit trace; add it to the request's unit, or end the line with // outside-unit: why`)
    }
  }
  return problems
}

/**
 * An ability declared `audit: false` writes no entry, so a changing route under it is a change the
 * trail cannot explain; only those listed in audit-baseline.json under `quiet` may stay.
 */
export function checkQuietAbilities(modules: Loaded[], registry: Registry, quiet: readonly string[]): string[] {
  const problems: string[] = []
  const used = new Set<string>()
  for (const route of allRoutes(modules)) {
    if (route.method === 'get' || route.method === 'head' || !route.ability) continue
    if (registry.abilities.get(route.ability)?.decl.audit !== false) continue
    used.add(route.ability)
    if (!quiet.includes(route.ability)) problems.push(`${route.file}: changes something under ${route.ability}, which says audit: false, so the change would leave no entry; drop audit: false`)
  }
  for (const ability of quiet) if (!used.has(ability)) problems.push(`audit-baseline.json: quiet lists ${ability}, which no changing route uses with audit: false any more; take it off`)
  return problems
}
