// One change in the audit log: who made it and under what, each audit entry with its detail, the
// tables it wrote, the chain of changes that led to it and the background work it caused.
import { desc, eq } from 'drizzle-orm'
import { getRouterParam } from 'nuxt/server'
import { defineRoute, refuse, useDb } from '#kit'
import { auditUnits } from '#modules/core'
import { describeUnits } from '../../../activity'

const MOST_STEPS = 10 // not-policy: how far back the chain of causes is followed
const MOST_CAUSED = 50 // not-policy: one page of background work

export default defineRoute({
  ability: 'core.audit.view',
  record: event => ['core.change', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const db = useDb()
  const find = async (id: string) => (await db.select().from(auditUnits).where(eq(auditUnits.id, id)).limit(1))[0]
  const unit = await find(record!.id)
  if (!unit) return refuse('core.not-found', 'There is no such change in the audit log.', { status: 404 })
  // The changes that led here, nearest first. A cause that wrote nothing tracked left no record, so the chain stops there.
  const chain = []
  for (let cause = unit.originUnitId; cause && chain.length < MOST_STEPS; cause = chain.at(-1)!.originUnitId) {
    const found = await find(cause)
    if (!found) break
    chain.push(found)
  }
  const caused = await db.select().from(auditUnits).where(eq(auditUnits.originUnitId, unit.id)).orderBy(desc(auditUnits.at)).limit(MOST_CAUSED)
  const [change] = await describeUnits([unit], { details: true })
  return {
    change: { ...change!, requestId: unit.requestId },
    causes: await describeUnits(chain),
    caused: await describeUnits(caused),
  }
})
