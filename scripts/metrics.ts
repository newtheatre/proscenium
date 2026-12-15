// bun run metrics: measures what ESLint cannot (import cycles, duplication, type coverage, ignore
// comments) and compares it with metrics.json, failing if any is worse. `--update` records the
// current figures; `worker` measures the built Worker in .output instead.
import { existsSync, readdirSync, readFileSync, writeFileSync, appendFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { $ } from 'bun'
import madge from 'madge'

type Metric = { value: number, better: 'lower' | 'higher', label: string, unit?: string }
const BASELINE = 'metrics.json'
const mode = process.argv[2] === 'worker' ? 'worker' : 'source'
const update = process.argv.includes('--update')

async function cycles(): Promise<number> {
  // Runtime imports only: a type-only import cannot change the order modules load in.
  const graph = await madge(['layers', 'scripts'], {
    fileExtensions: ['ts'],
    tsConfig: '.nuxt/tsconfig.server.json',
    excludeRegExp: [/\/tests\//, /\.vue$/],
    detectiveOptions: { ts: { skipTypeImports: true }, tsx: { skipTypeImports: true } },
  })
  const found = graph.circular()
  for (const cycle of found) console.log(`  cycle: ${cycle.join(' -> ')}`)
  return found.length
}

async function duplication(): Promise<number> {
  const out = join(process.env.TMPDIR ?? '/tmp', 'proscenium-jscpd')
  rmSync(out, { recursive: true, force: true })
  await $`bunx jscpd layers scripts --format typescript,vue --min-tokens 70 --ignore ${'**/tests/**,**/migrations/**,**/*.json'} --reporters json --output ${out} --silent`.quiet().nothrow()
  const report = JSON.parse(readFileSync(join(out, 'jscpd-report.json'), 'utf8'))
  return report.statistics.total.duplicatedLines
}

// type-coverage reads `paths` only against a baseUrl, so without one every #alias import fails to
// resolve and the callbacks given to it (a table's `extra: t => ...`) count as untyped.
async function typeCoverage(name: 'server' | 'app'): Promise<number> {
  const project = `.nuxt/tsconfig.coverage.${name}.json`
  writeFileSync(project, JSON.stringify({ extends: `./tsconfig.${name}.json`, compilerOptions: { baseUrl: '.' } }))
  const text = await $`bunx type-coverage -p ${project} --strict`.quiet().nothrow().text()
  const match = text.match(/\((\d+) \/ (\d+)\) ([\d.]+)%/)
  if (!match) throw new Error(`type-coverage gave no figure for ${project}:\n${text}`)
  return Math.floor(Number(match[3]) * 100) / 100
}

async function ignoreComments(): Promise<number> {
  const text = await $`git grep -nE ${'@ts-ignore|@ts-expect-error|@ts-nocheck|eslint-disable'} -- ${'layers'} ${'scripts'} ${'site'} ${':!**/tests/**'} ${':!scripts/metrics.ts'}`.quiet().nothrow().text()
  return text.split('\n').filter(Boolean).length
}

function gzipSize(dir: string): number {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) total += gzipSize(path)
    else if (/\.(m?js|wasm)$/.test(entry.name)) total += gzipSync(readFileSync(path)).length
  }
  return total
}

type ManifestChunk = { file: string, isEntry?: boolean, imports?: string[] }
const MANIFESTS = ['.nuxt/dist/server/client.manifest.mjs', 'node_modules/.cache/nuxt/.nuxt/dist/server/client.manifest.mjs']

// What the browser loads before a page can run: the entry and everything it imports statically, and
// the most any one page adds to that. A barrel import that pulls a catalogue into the entry shows here.
async function firstLoad(): Promise<{ entryKB: number, pageKB: number }> {
  const found = MANIFESTS.find(existsSync)
  if (!found) throw new Error('No client manifest; run bun run build first')
  const manifest = (await import(join(process.cwd(), found))).default as Record<string, ManifestChunk>
  const closure = (key: string, seen = new Set<string>()): Set<string> => {
    const chunk = manifest[key]
    if (!chunk || seen.has(chunk.file)) return seen
    seen.add(chunk.file)
    for (const next of chunk.imports ?? []) closure(next, seen)
    return seen
  }
  const kb = (files: Iterable<string>) => Math.round([...files].reduce((sum, file) => sum + gzipSync(readFileSync(join('.output/public/_nuxt', file))).length, 0) / 1024)
  const entryKey = Object.keys(manifest).find(key => manifest[key]!.isEntry)!
  const entry = closure(entryKey)
  const pages = Object.keys(manifest).filter(key => key.includes('/pages/'))
  const pageKB = Math.max(0, ...pages.map(key => kb([...closure(key)].filter(file => !entry.has(file)))))
  return { entryKB: kb(entry), pageKB }
}

async function measure(): Promise<Record<string, Metric>> {
  if (mode === 'worker') {
    if (!existsSync('.output/server')) throw new Error('No .output/server; run bun run build first')
    const nitro = '.output/server/chunks/nitro/nitro.mjs'
    const { entryKB, pageKB } = await firstLoad()
    return {
      workerGzipKB: { value: Math.round(gzipSize('.output/server') / 1024), better: 'lower', label: 'Worker code, gzipped', unit: 'KB' },
      nitroGzipKB: { value: Math.round(gzipSync(readFileSync(nitro)).length / 1024), better: 'lower', label: 'nitro.mjs, gzipped', unit: 'KB' },
      browserGzipKB: { value: Math.round(gzipSize('.output/public/_nuxt') / 1024), better: 'lower', label: 'Browser JavaScript, gzipped', unit: 'KB' },
      entryGzipKB: { value: entryKB, better: 'lower', label: 'Browser entry and its imports, gzipped', unit: 'KB' },
      pageGzipKB: { value: pageKB, better: 'lower', label: 'Most one page adds to the entry, gzipped', unit: 'KB' },
    }
  }
  return {
    importCycles: { value: await cycles(), better: 'lower', label: 'Import cycles' },
    duplicatedLines: { value: await duplication(), better: 'lower', label: 'Duplicated lines' },
    typeCoverageServer: { value: await typeCoverage('server'), better: 'higher', label: 'Type coverage, server (strict)', unit: '%' },
    typeCoverageApp: { value: await typeCoverage('app'), better: 'higher', label: 'Type coverage, app .ts (strict)', unit: '%' },
    ignoreComments: { value: await ignoreComments(), better: 'lower', label: 'ts-ignore and eslint-disable comments' },
    auditGaps: { value: auditGaps(), better: 'lower', label: 'Actions with no audit entry (audit-baseline.json)' },
    auditUnreached: { value: auditUnreached(), better: 'lower', label: 'Changing sources no test reaches (audit-baseline.json)' },
  }
}

function auditGaps(): number {
  const baseline = JSON.parse(readFileSync('audit-baseline.json', 'utf8')) as { bare: string[], quiet?: string[] }
  return baseline.bare.length + (baseline.quiet?.length ?? 0)
}

function auditUnreached(): number {
  return ((JSON.parse(readFileSync('audit-baseline.json', 'utf8')) as { unreached?: string[] }).unreached ?? []).length
}

// Size grows with features, so the Worker may grow by this share in one change before it fails.
const WORKER_ALLOWANCE = 0.05 // not-policy: a review prompt, not a rule of the theatre's
// A percentage moves a little with every change in a large codebase; a real slide is bigger.
const PERCENT_ALLOWANCE = 0.1 // not-policy: percentage points

const baseline: Record<string, number> = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : {}
const now = await measure()
const rows: string[] = ['| Metric | Baseline | Now | |', '| --- | --- | --- | --- |']
const worse: string[] = []
let improved = false
for (const [key, m] of Object.entries(now)) {
  const was = baseline[key]
  const allowance = was === undefined ? 0 : mode === 'worker' ? was * WORKER_ALLOWANCE : m.unit === '%' ? PERCENT_ALLOWANCE : 0
  const isWorse = was !== undefined && (m.better === 'lower' ? m.value > was + allowance : m.value < was - allowance)
  const isBetter = was !== undefined && (m.better === 'lower' ? m.value < was : m.value > was)
  improved ||= isBetter
  if (isWorse) worse.push(`${m.label}: ${was}${m.unit ?? ''} -> ${m.value}${m.unit ?? ''}`)
  rows.push(`| ${m.label} | ${was === undefined ? 'none' : `${was}${m.unit ?? ''}`} | ${m.value}${m.unit ?? ''} | ${isWorse ? 'worse' : isBetter ? 'better' : ''} |`)
}
console.log(rows.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Quality metrics (${mode})\n\n${rows.join('\n')}\n\n`)

if (update) {
  const next = { ...baseline }
  for (const [key, m] of Object.entries(now)) next[key] = m.value
  writeFileSync(BASELINE, `${JSON.stringify(next, null, 2)}\n`)
  console.log(`\nWrote ${BASELINE}.`)
}
else if (worse.length) {
  console.log(`\nWorse than ${BASELINE}:\n  ${worse.join('\n  ')}\nFix it, or if the change is deliberate (a Worker that grew with a feature), run \`bun run metrics${mode === 'worker' ? ' worker' : ''} --update\` and say why in the PR.`)
  process.exit(1)
}
else if (improved) console.log(`\nBetter than ${BASELINE}: run \`bun run metrics${mode === 'worker' ? ' worker' : ''} --update\` and commit it to lock the gain in.`)
