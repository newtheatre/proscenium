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

// The festival proper: one file for the lead-up and one per festival day, from the same choices,
// so the people who book in the lead-up are the ones who turn up (or not) on the day.
// bun sim/timeline.ts festival <lead-up start ISO> [seed] [lead-up hours] [share of people]
type Perf = { id: string, productionId: string, title: string, space: string, startsAt: number, endsAt: number, ticketed: boolean, category: string }
const VENUE_OF: Record<string, string> = { 'Main Stage': 'Wolf Stage', 'Ramphal Theatre 1': 'Spears Theatre', 'Ramphal Theatre 2': 'Atlas Theatre', 'FAB Terrace': 'FAB Terrace', 'Gallery': 'Gallery', 'Cinema': 'Cinema (R0.21)' }
const CAPACITY: Record<string, number> = { 'Wolf Stage': 200, 'Spears Theatre': 65, 'Atlas Theatre': 46, 'FAB Terrace': 50, 'The Graduate': 60 }
const SIGN_UPS: Record<string, [string, number]> = { 'exec': ['Event control', 3], 'venue-manager': ['Venue manager', 4], 'venue-tech': ['Venue technician', 4], 'steward': ['Steward', 3], 'tech': ['Tech crew', 3], 'streaming': ['Streaming', 2], 'photography': ['Photography', 2], 'catering': ['Catering', 3], 'liaison': ['Artist liaison', 2], 'welfare': ['Welfare', 2] }
const files: Record<string, typeof actions> = {}
function festival() {
  const hours = Number(process.argv[5] ?? 38)
  const share = Number(process.argv[6] ?? 1)
  const perfs = JSON.parse(readFileSync(process.env.PERFS ?? 'sim/out/performances.json', 'utf8')) as Perf[]
  const slug = process.env.SLUG ?? 'wsaf-2026-simulation'
  const days = [...new Set(perfs.map(p => new Date(p.startsAt).toISOString().slice(0, 10)))].sort()
  const end = start + hours * 3_600_000
  const within = (from: number, to: number) => from + Math.floor(random.next() * (to - from))
  const people = cast.people.filter(() => random.next() < share)
  const lead: typeof actions = []
  const put = (list: typeof actions, at: number, p: Person, kind: string, args?: Record<string, unknown>) => list.push({ at, person: p.key, email: p.email, kind, args })
  // Crew and venue teams take up their invitations early and sign up for shifts; some drop out silently later.
  for (const p of people.filter(p => SIGN_UPS[p.role])) {
    const at = within(start, start + (end - start) * 0.4)
    put(lead, at, p, 'sign-in')
    // The dry run leaves the festival's crew shifts alone; only its door shifts are taken.
    if (process.env.NO_CREW) continue
    const [duty, count] = SIGN_UPS[p.role]!
    put(lead, at + 120_000 + random.int(0, 600) * 1000, p, 'crew-sign-up', { duty, count, venue: p.venue ? VENUE_OF[p.venue] ?? p.venue : '' })
  }
  // Performers look up their slot.
  for (const p of people.filter(p => p.role === 'performer')) {
    const at = within(start, end)
    put(lead, at, p, 'sign-in')
    put(lead, at + 90_000, p, 'browse', { path: `/festival/${slug}` })
  }
  // Audience with accounts: a rush when the programme goes up, then a steady trickle. Planners star
  // shows they like and book the ticketed ones; the rest browse and decide on the day.
  const booked = new Map<string, { p: Person, perf: Perf, quantity: number }[]>()
  const seatsAsked = new Map<string, number>()
  for (const p of people.filter(p => p.role === 'audience')) {
    const at = random.chance(0.3) ? within(start, start + 3 * 3_600_000) : within(start, end)
    const liked = random.shuffle(perfs.filter(x => p.likes.includes(x.category) || random.chance(0.08)))
    put(lead, at, p, 'browse', { path: `/festival/${slug}` })
    put(lead, at + 20_000, p, 'browse', { path: `/festival/${slug}/${random.pick(days)}` })
    if (p.planner < 0.35) continue
    put(lead, at + 40_000, p, 'sign-in')
    let t = at + 160_000
    for (const perf of liked.slice(0, random.int(1, 4))) {
      put(lead, t, p, 'plan-add', { performanceId: perf.id })
      t += random.int(10, 60) * 1000
      if (perf.ticketed && p.planner > 0.6) {
        const quantity = random.weighted([[1, 6], [2, 3], [3, 1]] as [number, number][])
        put(lead, t, p, 'book', { performanceId: perf.id, quantity, name: p.name })
        seatsAsked.set(perf.id, (seatsAsked.get(perf.id) ?? 0) + quantity)
        booked.set(perf.id, [...(booked.get(perf.id) ?? []), { p, perf, quantity }])
        t += random.int(20, 90) * 1000
      }
    }
  }
  files.leadup = lead
  // Each festival day: arrivals and door scanning at ticketed shows, tally counts at walk-up ones.
  const stewards = (space: string) => cast.people.filter(p => (p.role === 'steward' || p.role === 'venue-manager') && (p.venue ? VENUE_OF[p.venue] ?? p.venue : '') === space && !p.silentDropout)
  const busy = new Map<string, [number, number][]>()
  for (const day of days) {
    const list: typeof actions = []
    for (const perf of perfs.filter(x => new Date(x.startsAt).toISOString().slice(0, 10) === day)) {
      // The door steward takes the show's door shift in the lead-up; nobody is given two shows that overlap.
      const free = (p: Person) => !(busy.get(p.key) ?? []).some(([a, b]) => a < perf.endsAt + 15 * 60_000 && b > perf.startsAt - 45 * 60_000)
      const crew = stewards(perf.space).filter(free)
      const door = crew.length ? random.pick(crew) : random.pick(cast.people.filter(p => p.role === 'steward' && !p.silentDropout && free(p)))
      busy.set(door.key, [...(busy.get(door.key) ?? []), [perf.startsAt - 45 * 60_000, perf.endsAt + 15 * 60_000]])
      put(lead, within(start, start + (end - start) * 0.6), door, 'crew-sign-up', { performanceId: perf.id, productionId: perf.productionId, count: 1 })
      if (perf.ticketed) {
        for (let t = perf.startsAt - 30 * 60_000; t <= perf.startsAt + 15 * 60_000; t += 2 * 60_000) put(list, t, door, 'door-sweep', { performanceId: perf.id, device: `${perf.space} door` })
        for (const b of booked.get(perf.id) ?? []) if (!random.chance(b.p.flake)) put(list, within(perf.startsAt - 25 * 60_000, perf.startsAt + 5 * 60_000), b.p, 'arrive', { performanceId: perf.id })
      }
      else {
        const minutes = Math.max(10, (perf.endsAt - perf.startsAt) / 60_000)
        const crowd = Math.round((CAPACITY[perf.space] ?? 60) * (0.15 + random.next() * 0.6) * Math.min(1, minutes / 60 + 0.3))
        let left = crowd
        for (let t = perf.startsAt - 5 * 60_000; left > 0 && t < perf.endsAt; t += 60_000 * random.int(1, 4)) {
          const quantity = Math.min(left, random.int(1, 6))
          put(list, t, door, 'headcount', { performanceId: perf.id, quantity, device: `${perf.space} tally` })
          left -= quantity
        }
      }
    }
    for (const p of random.shuffle(cast.people.filter(p => p.role === 'audience')).slice(0, Math.round(300 * share))) put(list, within(Date.parse(`${day}T09:00:00Z`), Date.parse(`${day}T21:00:00Z`)), p, 'browse', { path: random.pick([`/festival/${slug}/${day}`, `/festival/${slug}/now`, '/events', '/venues']) })
    files[`day-${day}`] = list
  }
  const over = [...seatsAsked].map(([id, n]) => ({ perf: perfs.find(p => p.id === id)!, n })).filter(x => x.n > (CAPACITY[x.perf.space] ?? 999))
  console.error(JSON.stringify({ oversubscribed: over.map(x => `${x.perf.title} ${x.n}/${CAPACITY[x.perf.space]}`) }))
}
phases.festival = festival

if (!phases[phase]) throw new Error(`No phase "${phase}": ${Object.keys(phases).join(', ')}`)
phases[phase]!()
if (!Object.keys(files).length) files[phase] = actions
const prefix = process.env.PREFIX ?? ''
for (const [name, list] of Object.entries(files)) {
  list.sort((a, b) => a.at - b.at)
  writeFileSync(`sim/timelines/${prefix}${name}.json`, JSON.stringify(list))
  console.error(JSON.stringify({ file: `${prefix}${name}`, from: new Date(list[0]?.at ?? start).toISOString(), to: new Date(list.at(-1)?.at ?? start).toISOString(), actions: list.length, kinds: list.reduce<Record<string, number>>((m, a) => ({ ...m, [a.kind]: (m[a.kind] ?? 0) + 1 }), {}) }))
}
