// The interface's own table: a person's pinned rows of the console sidebar (UI-49).
import { integer, primaryKey, text } from 'drizzle-orm/sqlite-core'
import { defineTable, col } from '#kit/db'

/** One pinned row: a console entry's id, or an area's. A pin the person cannot open now is kept, not drawn. */
export const navigationPins = defineTable('core_navigation_pins', {
  accountId: col.account('account_id', { role: 'subject', onMerge: 'handler' }),
  entryId: col.internal(text('entry_id').notNull()),
  position: col.internal(integer('position').notNull()),
}, {
  realm: 'operational',
  onErasure: 'delete-row',
  extra: t => [primaryKey({ columns: [t.accountId, t.entryId] })],
})

export const navigationTables = { navigationPins }
