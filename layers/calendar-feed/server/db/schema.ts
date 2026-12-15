// One private feed address per account (C-70, CF1): only a keyed hash of the token is kept. A merge leaves
// each account's row where it is (both may hold one), and Reset ends every address in the person's scope.
import { integer, primaryKey, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { col, defineTable } from '#kit/db'

export const tokens = defineTable('calendar_feed_tokens', {
  accountId: col.account('account_id', { role: 'subject', onMerge: 'alias' }),
  tokenHash: col.internal(text('token_hash').notNull()),
  generation: col.internal(integer('generation').notNull().default(1)),
  createdAt: col.createdAt(),
  // The first time a calendar fetched this address; cleared by Reset, as the old subscription stops.
  fetchedAt: col.timestamp('fetched_at'),
}, {
  realm: 'members',
  subject: 'account_id',
  onErasure: 'delete-row',
  extra: t => [
    primaryKey({ columns: [t.accountId] }),
    uniqueIndex('calendar_feed_tokens_token').on(t.tokenHash),
  ],
})

export const tables = { tokens }
