// Complimentary tickets arrangements (spec part 13): kept apart from the rest of Companies' tables.
import { integer, text, check, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'

const NOTE = 600 // not-policy: the column's bound

/** A company's complimentary tickets arrangement (part 13): its contacts may ask, within an allowance per production. */
export const compArrangements = defineTable('companies_comp_arrangements', {
  id: col.id(),
  companyId: col.ref('companies_companies'),
  reasonTermId: col.internal(text('reason_term_id').notNull()),
  placesPerProduction: col.internal(integer('places_per_production').notNull()),
  needsApproval: col.internal(integer('needs_approval', { mode: 'boolean' }).notNull().default(false)),
  endsOn: col.internal(text('ends_on')),
  note: col.internal(text('note')),
  createdBy: col.account('created_by', { role: 'actor', nullable: true }),
  endedAt: col.timestamp('ended_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'cpt',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('companies_comp_arrangements_company').on(t.companyId),
    check('companies_comp_arrangements_places', sql`${t.placesPerProduction} >= 0`),
    check('companies_comp_arrangements_ends_on', sql`${t.endsOn} IS NULL OR ${t.endsOn} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`),
    check('companies_comp_arrangements_note', sql`${t.note} IS NULL OR length(${t.note}) <= ${sql.raw(String(NOTE))}`),
  ],
})
