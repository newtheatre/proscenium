// Builds the synthetic cast from the programme: bun sim/cast.ts [seed] > sim/out/cast.json
import programme from './data/programme.json'
import { seeded } from './lib/random'
import { FIRST, LAST } from './lib/names'
import type { Person, Role, Session } from './lib/types'

const seed = Number(process.argv[2] ?? 2026)
const random = seeded(seed)
const sessions = programme as Session[]
const DOMAIN = 'wsaf-sim.invalid'
const CATEGORIES = [...new Set(sessions.map(s => s.category))]
const VENUES = ['Main Stage', 'Ramphal Theatre 1', 'Ramphal Theatre 2', 'FAB Terrace', 'The Graduate', 'Gallery', 'Cinema']

const people: Person[] = []
const used = new Set<string>()
function person(role: Role, extra: Partial<Person> = {}): Person {
  let name = ''
  do name = `${random.pick(FIRST)} ${random.pick(LAST)}`
  while (used.has(name) && used.size < FIRST.length * LAST.length)
  used.add(name)
  const key = `${role}-${people.filter(p => p.role === role).length + 1}`
  const p: Person = {
    key, name, role,
    email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}.${people.length + 1}@${DOMAIN}`,
    likes: random.shuffle([...CATEGORIES]).slice(0, random.int(1, 3)),
    planner: random.next(),
    flake: 0.05 + random.next() * 0.25,
    ...extra,
  }
  people.push(p)
  return p
}

// Exec and event control (12).
for (let i = 0; i < 12; i++) person('exec')
// A venue manager and a venue technical manager or two for each staffed venue (16).
const staffed = ['Main Stage', 'Ramphal Theatre 1', 'Ramphal Theatre 2', 'FAB Terrace', 'Gallery', 'Cinema']
for (const venue of staffed) {
  person('venue-manager', { venue })
  if (venue !== 'Gallery' && venue !== 'Cinema') person('venue-tech', { venue })
}
for (const venue of ['Main Stage', 'Ramphal Theatre 1', 'Ramphal Theatre 2', 'FAB Terrace']) person('venue-manager', { venue })
// Crew (70).
const crewMix: [Role, number][] = [['steward', 30], ['tech', 14], ['streaming', 6], ['photography', 5], ['catering', 8], ['liaison', 3], ['welfare', 4]]
for (const [role, n] of crewMix) {
  for (let i = 0; i < n; i++) person(role, { venue: role === 'steward' ? random.pick(staffed) : undefined, silentDropout: random.chance(0.08) })
}
// Performers: one to five per company, about 160 across the programme's companies.
const companies = [...new Set(sessions.map(s => s.company).filter((c): c is string => !!c))]
for (const company of companies) {
  const n = random.weighted([[1, 3], [2, 4], [3, 3], [5, 1]] as [number, number][])
  for (let i = 0; i < n; i++) person('performer', { company })
}
// A few crew also perform (the rota must not clash with their slot).
for (const crew of random.shuffle(people.filter(p => p.role === 'steward' || p.role === 'tech')).slice(0, 6)) {
  crew.alsoPerforms = random.pick(companies)
}
// Audience with accounts, up to about 3,200 people in all.
while (people.length < 3200) {
  const p = person('audience')
  if (random.chance(0.01)) p.under18 = true
  if (random.chance(0.03)) p.accessNeeds = random.pick(['companion', 'aisle', 'step-free'] as const)
}

const counts = people.reduce<Record<string, number>>((m, p) => ({ ...m, [p.role]: (m[p.role] ?? 0) + 1 }), {})
console.error(JSON.stringify({ seed, people: people.length, companies: companies.length, counts }))
console.log(JSON.stringify({ seed, domain: DOMAIN, venues: VENUES, companies, people }, null, 1))
