// What a company merge moved in Fundraising (E3), so its undo puts back exactly those rows.
import { primaryKey, text } from 'drizzle-orm/sqlite-core'
import { col, defineTable } from '#kit/db'

export const MOVED_KINDS = ['donation', 'sponsorship', 'grant'] as const

export const companyMoves = defineTable('fundraising_company_moves', {
  mergeId: col.internal(text('merge_id').notNull()),
  kind: col.internal(text('kind', { enum: MOVED_KINDS }).notNull()),
  rowId: col.internal(text('row_id').notNull()),
  createdAt: col.createdAt(),
}, {
  realm: 'operational',
  subject: 'none',
  extra: t => [primaryKey({ columns: [t.mergeId, t.kind, t.rowId] })],
})
