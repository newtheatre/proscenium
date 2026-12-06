// Writes a bar tab off with a reason (BAR-26): never by the person who opened it or holds it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { writeOff, writeOffInput } from '../../../../tab-records'

export default defineRoute({ ability: 'bar.tab.write-off', rateLimit: 'write', input: writeOffInput }, async (event, { unit, actor, input }) => {
  await writeOff(unit, actor, getRouterParam(event, 'id', { decode: true })!, input)
  return { ok: true }
})
