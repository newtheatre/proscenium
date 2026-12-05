// Writes sim/out/performances.json from the festival season's productions and the seed state: bun sim/perfs.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { api, ownerClient } from './lib/client'

const state = JSON.parse(readFileSync('sim/out/seed-state.json', 'utf8'))
const programme = JSON.parse(readFileSync('sim/data/programme.json', 'utf8')) as { title: string, category: string, company: string | null }[]
const client = await ownerClient()
const spaceName = new Map(Object.entries(state.spaces as Record<string, string>).map(([k, v]) => [v, k]))
const productions: { id: string, title: string }[] = []
for (let page = 1; ; page++) {
  const rows = (await api<{ rows: { id: string, title: string }[] }>(client, 'GET', `/api/core/productions?season=${state.seasonId}&size=100&page=${page}`)).rows
  productions.push(...rows.filter(r => !r.title.startsWith('Dry run')))
  if (rows.length < 100) break
}
const out: object[] = []
for (const p of productions) {
  const { performances } = await api<{ performances: { id: string, spaceId: string, startsAt: number, endsAt: number, state: string }[] }>(client, 'GET', `/api/core/productions/${p.id}/performances`)
  for (const d of performances.filter(d => d.state === 'scheduled')) {
    out.push({ id: d.id, productionId: p.id, title: p.title, space: spaceName.get(d.spaceId) ?? d.spaceId, startsAt: d.startsAt, endsAt: d.endsAt, ticketed: !!state.ticketed?.[p.id], category: programme.find(s => s.title.trim() === p.title.trim())?.category ?? 'Other' })
  }
}
out.sort((a, b) => (a as { startsAt: number }).startsAt - (b as { startsAt: number }).startsAt)
writeFileSync('sim/out/performances.json', JSON.stringify(out, null, 1))
console.log(out.length, out.filter(p => (p as { ticketed: boolean }).ticketed).length, [...new Set(out.map(p => (p as { space: string }).space))])
