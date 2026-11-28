// The Deploy to Cloudflare button asks for each secret named in .dev.vars.example, described from
// package.json's cloudflare.bindings, so every secret a site needs is in both (foundations 08, Secrets).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../lib/paths.ts'
import type { Loaded } from '../lib/load.ts'

const EXAMPLE_FILE = '.dev.vars.example'

/** The names a dotenv file sets, ignoring blank lines and comments. */
export function exampleNames(source: string): string[] {
  return source.split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => line.split('=')[0]!.replace(/^export\s+/, '').trim())
}

export function deployButtonProblems(needed: readonly string[], example: string | null, bindings: unknown): string[] {
  if (example === null) return [`${EXAMPLE_FILE} is missing: list ${needed.join(', ')} in it so the Deploy to Cloudflare button asks for them`]
  const listed = exampleNames(example)
  const described = (bindings && typeof bindings === 'object' ? bindings : {}) as Record<string, { description?: unknown }>
  const problems: string[] = []
  for (const name of needed) {
    if (!listed.includes(name)) problems.push(`${EXAMPLE_FILE}: add ${name}= so the deploy button asks for it`)
    const text = described[name]?.description
    if (typeof text !== 'string' || !text.trim()) problems.push(`package.json: give cloudflare.bindings.${name}.description, the sentence the deploy button shows beside it`)
  }
  for (const name of listed) {
    if (!needed.includes(name)) problems.push(`${EXAMPLE_FILE}: ${name} is not a secret any module needs; remove it, or declare it in a module's secrets`)
  }
  return problems
}

export function checkDeployButton(modules: Loaded[]): string[] {
  const needed = modules.flatMap(m => Object.entries(m.manifest.secrets ?? {})
    .filter(([, decl]) => decl.needed !== 'optional')
    .map(([name]) => name))
  const file = join(ROOT, EXAMPLE_FILE)
  const example = existsSync(file) ? readFileSync(file, 'utf8') : null
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { cloudflare?: { bindings?: unknown } }
  return deployButtonProblems(needed, example, pkg.cloudflare?.bindings)
}
