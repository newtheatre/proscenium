// bun run check:conformance — the conformance checks of the Foundations test plan (F-10). Each
// prints what it found, naming the file and what to do; any problem fails the run.
import { loadRegistry, LoadError } from './lib/load.ts'
import { checkPageAddresses, checkRoutes } from './checks/routes.ts'
import { checkMigrations } from './checks/migrations.ts'
import { checkAbilities, checkAccountComparisons, checkChangeCounts, checkWebAddresses, checkContentTokens, checkEventsAndJobs, checkImports, checkNavigation, checkPolicyNumbers, checkLiteralKeys, checkSealSpecial, checkTranslations } from './checks/source.ts'
import { checkAreas, checkSidebar } from './checks/sidebar.ts'
import { checkSite } from './checks/site.ts'
import { checkPolicies } from './checks/policies.ts'
import { checkInterface } from './checks/interface.ts'
import { checkPracticeCoverage } from './checks/practice.ts'
import { readFileSync } from 'node:fs'
import { checkOutsideUnitWrites, checkQuietAbilities } from './checks/audit.ts'
import { checkDeployButton } from './checks/deploy.ts'

let failed = 0
function report(name: string, problems: string[]) {
  console.log(`${problems.length ? '✗' : '✓'} ${name}`)
  for (const p of problems) console.log(`    ${p}`)
  failed += problems.length
}

/** A rule not yet enforced: what it finds is printed and counted, and fails nothing. */
function note(name: string, problems: string[]) {
  console.log(`${problems.length ? '○' : '✓'} ${name}${problems.length ? ` (${problems.length} to clear before this is enforced)` : ''}`)
  for (const p of problems) console.log(`    ${p}`)
}

let loaded: Awaited<ReturnType<typeof loadRegistry>>
try {
  loaded = await loadRegistry()
  report('Manifests, tables and data classes', [])
}
catch (error) {
  if (!(error instanceof LoadError)) throw error
  report('Manifests, tables and data classes', [error.message])
  process.exit(1)
}
const { modules, registry } = loaded

report('Routes', checkRoutes(registry, modules))
report('Reserved addresses', checkPageAddresses())
report('Abilities', checkAbilities(modules, registry))
report('Settings quoted in content', checkContentTokens(registry))
report('Policies', checkPolicies(modules, registry))
report('The site\'s menu and page components', checkSite(registry, source => Bun.YAML.parse(source)))
report('Events and jobs', checkEventsAndJobs(modules, registry))
report('Imports, bindings and outside calls', checkImports(modules))
report('Numbers that should be settings', checkPolicyNumbers(modules))
report('Reads by account go through the account scope', checkAccountComparisons(modules, registry))
report('sealSpecial and sealColumn write encrypted columns, never a token', checkSealSpecial(modules, registry))
report('Every change goes through the unit of work, which records it', checkOutsideUnitWrites(modules))
report('Changes under an ability that writes no audit entry', checkQuietAbilities(modules, registry, JSON.parse(readFileSync('audit-baseline.json', 'utf8')).quiet ?? []))
report('Counts of changed rows are tested against nought, and SQL never reads changes()', checkChangeCounts(modules))
report('Stored links are web addresses', checkWebAddresses(modules))
report('Translations', [...checkTranslations(modules, registry), ...checkLiteralKeys(modules)])
report('Navigation coverage', [...checkNavigation(modules, registry), ...checkAreas(modules)])
note('The console sidebar lists places, not tables', checkSidebar(modules))
report('Every live page can be practised', checkPracticeCoverage(modules))
report('Screens are built from the kit', checkInterface(modules))
report('Migrations', await checkMigrations(modules, registry))
report('The deploy button asks for every secret the site needs', checkDeployButton(modules))

console.log('\nChecked elsewhere: the erasure scan runs after every integration test file, and soft-dependency switching (bun run test:soft-dependencies, nightly in CI). Not yet checked: owned paths (fork CI only: bun run check:paths).')
console.log(failed ? `\n${failed} problem${failed === 1 ? '' : 's'} found.` : '\nEverything conforms.')
process.exit(failed ? 1 : 0)
