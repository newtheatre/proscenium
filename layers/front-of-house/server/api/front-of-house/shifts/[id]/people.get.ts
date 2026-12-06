// The person picker on a shift's "Add a person" (FH-12): whoever runs the rota for this performance
// may find people to put on it, without the site-wide people search (Matt, 17 November: a module
// may offer the picker's search inside one narrow screen under its own ability). The same answer as
// the core's picker, never contact details, with how available each said they are then (FH-48).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { searchAccounts } from '#modules/core'
import { levelsOver } from '../../../../levels'
import { getShift } from '../../../../shifts'
import { say } from '../../../../words'

export default defineRoute({
  ability: 'front-of-house.shift.manage',
  record: event => ['front-of-house.shift', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
  input: z.object({ q: z.string().trim().min(3).max(120) }), // not-policy: the search index needs three letters
}, async (_event, { input, record, actor }) => {
  const people = await searchAccounts(input.q)
  const shift = await getShift(record!.id!)
  if (!shift) return { people }
  const levels = await levelsOver(people.map(p => ({ accountId: p.id, from: shift.callAt, to: shift.endsAt })), actor)
  return { people: people.map((p, i) => levels[i] && levels[i] !== 'free' ? { ...p, note: say(`front-of-house.levels.${levels[i]}`) } : p) }
})
