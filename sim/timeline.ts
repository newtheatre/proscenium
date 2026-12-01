// Turns the cast into timed actions for the driver: bun sim/timeline.ts <phase> <start ISO> [seed]
// Writes sim/timelines/<phase>.json, which the driver loads from the spike branch.
import { readFileSync, writeFileSync } from 'node:fs'
import { seeded } from './lib/random'
import type { Person } from './lib/types'

const [phase = 'smoke', startIso = new Date(Date.now() + 15 * 60_000).toISOString(), seedArg = '2026'] = process.argv.slice(2)
const start = Date.parse(startIso)
const random = seeded(Number(seedArg) + phase.length)
const cast = JSON.parse(readFileSync('sim/out/cast.json', 'utf8')) as { people: Person[] }
const actions: { at: number, person: string, email: string, kind: string, args?: Record<string, unknown>, expect?: string }[] = []
const add = (at: number, p: Person, kind: string, args?: Record<string, unknown>) => actions.push({ at, person: p.key, email: p.email, kind, args })

const PAGES = ['/', '/events', '/venues', '/perform', '/crew', '/faq', '/about', '/accessibility']

const phases: Record<string, () => void> = {
  // Ten minutes: fifty people sign in by email code and look round the public pages.
  smoke() {
    for (const p of random.shuffle([...cast.people]).slice(0, 50)) {
      const at = start + random.int(0, 9 * 60) * 1000
      add(at, p, 'sign-in')
      for (let i = 0; i < 3; i++) add(at + 60_000 + random.int(0, 60) * 1000, p, 'browse', { path: random.pick(PAGES) })
    }
  },
}

if (!phases[phase]) throw new Error(`No phase "${phase}": ${Object.keys(phases).join(', ')}`)
phases[phase]!()
actions.sort((a, b) => a.at - b.at)
writeFileSync(`sim/timelines/${phase}.json`, JSON.stringify(actions))
console.error(JSON.stringify({ phase, start: new Date(start).toISOString(), actions: actions.length }))
