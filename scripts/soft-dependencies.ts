// bun run test:soft-dependencies [module]: the soft-dependency run (foundations M3). For each module
// and each module in its `uses`, the module's integration files that name that module run again with
// it kept off (TEST_MODULES_OFF); a file that never names it runs the same either way, so it is passed over.
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { $ } from 'bun'
import { findModules, loadManifest } from './lib/load.ts'

interface Pair { module: string, off: string, files: string[] }

function integrationFiles(root: string): string[] {
  const dir = join(root, 'tests/integration')
  if (!existsSync(dir)) return []
  return readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.test.ts')).map(f => join(dir, f))
}

async function pairs(only?: string): Promise<Pair[]> {
  const found = findModules().filter(m => m.owner === 'upstream')
  const manifests = await Promise.all(found.map(async f => ({ found: f, manifest: await loadManifest(f) })))
  const ids = new Set(manifests.map(m => m.manifest.id as string))
  const out: Pair[] = []
  for (const { found: f, manifest } of manifests) {
    if (only && manifest.id !== only) continue
    const files = integrationFiles(f.root).map(file => ({ file, text: readFileSync(file, 'utf8') }))
    for (const off of (manifest.uses ?? []) as string[]) {
      const naming = files.filter(t => ids.has(off) && t.text.includes(`'${off}'`)).map(t => t.file)
      if (naming.length) out.push({ module: manifest.id, off, files: naming })
    }
  }
  return out
}

interface Report { testResults: { name: string, assertionResults: { fullName: string, status: string }[], message?: string, status: string }[] }

async function run(pair: Pair): Promise<string[]> {
  const out = join(process.env.TMPDIR ?? '/tmp', `soft-${pair.module}-${pair.off}.json`)
  await $`bunx vitest run --project integration --reporter=json --outputFile=${out} ${pair.files}`.env({ ...process.env, TEST_MODULES_OFF: pair.off }).nothrow().quiet()
  if (!existsSync(out)) return ['(the run wrote no report)']
  const report = JSON.parse(readFileSync(out, 'utf8')) as Report
  return report.testResults.flatMap((file) => {
    const failed = file.assertionResults.filter(a => a.status === 'failed').map(a => `${file.name.replace(`${process.cwd()}/`, '')}: ${a.fullName}`)
    return failed.length || file.status !== 'failed' ? failed : [`${file.name.replace(`${process.cwd()}/`, '')}: ${file.message?.split('\n')[0] ?? 'failed'}`]
  })
}

const list = await pairs(process.argv[2])
console.log(`${list.length} soft links to check`)
let failures = 0
for (const pair of list) {
  const failed = await run(pair)
  failures += failed.length
  console.log(`${failed.length ? '✗' : '✓'} ${pair.module} with ${pair.off} off (${pair.files.length} file(s))`)
  for (const line of failed) console.log(`    ${line}`)
}
if (failures) {
  console.log(`\n${failures} test(s) failed with a soft dependency off. Either the module breaks without it (fix the module), or the test is about what the link adds: skip it with it.skipIf(keptOff('<module>')).`)
  process.exit(1)
}
