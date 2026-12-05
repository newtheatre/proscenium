// Writes sim/out/performances.json from the board and the seed state: bun sim/perfs.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { api, ownerClient } from './lib/client'

const state = JSON.parse(readFileSync('sim/out/seed-state.json', 'utf8'))
const programme = JSON.parse(readFileSync('sim/data/programme.json', 'utf8')) as { title: string, category: string, company: string | null }[]
const client = await ownerClient()
const review = await api(client, 'GET', `/api/programme-planning/plans/${state.planId}/publish`)
const spaceName = new Map(Object.entries(state.spaces as Record<string, string>).map(([k, v]) => [v, k]))
const out = (review.drafts as { performanceId: string, productionId: string, title: string, spaceId: string, startsAt: number, endsAt: number }[]).map(d => ({
  id: d.performanceId, productionId: d.productionId, title: d.title, space: spaceName.get(d.spaceId) ?? d.spaceId, startsAt: d.startsAt, endsAt: d.endsAt,
  ticketed: !!state.ticketed?.[d.productionId],
  category: programme.find(p => p.title.trim() === d.title.trim())?.category ?? 'Other',
}))
writeFileSync('sim/out/performances.json', JSON.stringify(out, null, 1))
console.log(out.length, out.filter(p => p.ticketed).length, [...new Set(out.map(p => p.space))])
