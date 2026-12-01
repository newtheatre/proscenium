// What a company merge moved in Budgets (Companies G5), so its undo puts back exactly those awards.
import { primaryKey, text } from 'drizzle-orm/sqlite-core'
import { col, defineTable } from '#kit/db'

export const companyMoves = defineTable('budgets_company_moves', {
  mergeId: col.internal(text('merge_id').notNull()),
  awardId: col.internal(text('award_id').notNull()),
  createdAt: col.createdAt(),
}, {
  realm: 'operational',
  subject: 'none',
  extra: t => [primaryKey({ columns: [t.mergeId, t.awardId] })],
})
