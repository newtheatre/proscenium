// Festival (spec part 2): a season made a festival, its days and the columns of its timetable.
// Running and over are worked out from the days, never stored. Later slices add plans, works and notes.
import { integer, text, check, index, primaryKey, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'
import { FESTIVAL_STATES, LIMITS, OPENS } from '../../shared/festival'
import { PLAN_SOURCES } from '../../shared/plan'
import { ENQUIRIES, ORDER_BY, SALE_STATES, WORK_STATES } from '../../shared/works'

const inList = (values: readonly string[]) => sql.raw(values.map(v => `'${v}'`).join(', '))
const upTo = (c: unknown, n: number) => sql`(${c} IS NULL OR length(${c}) BETWEEN 1 AND ${sql.raw(String(n))})`

/** One festival per season at most (FS-1). */
export const festivals = defineTable('festival_festivals', {
  id: col.id(),
  seasonId: col.ref('core_seasons'),
  state: col.internal(text('state', { enum: FESTIVAL_STATES }).notNull().default('draft')),
  opens: col.internal(text('opens', { enum: OPENS }).notNull().default('with-plan')),
  opensAt: col.timestamp('opens_at'),
  announcedAt: col.timestamp('announced_at'),
  wordEvent: col.public(text('word_event')),
  wordEvents: col.public(text('word_events')),
  wordFestival: col.public(text('word_festival')),
  info: col.public(text('info')),
  travelMinutes: col.internal(integer('travel_minutes')),
  createdBy: col.account('created_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  archivedAt: col.timestamp('archived_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'fvl',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('festival_festivals_season').on(t.seasonId),
    check('festival_festivals_state', sql`${t.state} IN (${inList(FESTIVAL_STATES)})`),
    check('festival_festivals_opens', sql`${t.opens} IN (${inList(OPENS)})`),
    check('festival_festivals_opens_at', sql`${t.opens} <> 'at-time' OR ${t.opensAt} IS NOT NULL`),
    check('festival_festivals_words', sql`${upTo(t.wordEvent, LIMITS.word)} AND ${upTo(t.wordEvents, LIMITS.word)} AND ${upTo(t.wordFestival, LIMITS.word)}`),
    check('festival_festivals_info', upTo(t.info, LIMITS.info)),
    check('festival_festivals_travel', sql`${t.travelMinutes} IS NULL OR ${t.travelMinutes} BETWEEN 0 AND ${sql.raw(String(LIMITS.travel))}`),
  ],
})

/** One festival day: an operating day, 04:00 to 04:00 in the theatre's zone, inside the season (FS-6). */
export const days = defineTable('festival_days', {
  festivalId: col.ref('festival_festivals'),
  operatingDay: col.localDate('operating_day').notNull(),
  label: col.public(text('label')),
  gridFrom: col.public(integer('grid_from')),
  gridUntil: col.public(integer('grid_until')),
  note: col.public(text('note')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  realm: 'operational',
  subject: 'none',
  extra: t => [
    primaryKey({ columns: [t.festivalId, t.operatingDay] }),
    check('festival_days_label', upTo(t.label, LIMITS.dayLabel)),
    check('festival_days_note', upTo(t.note, LIMITS.dayNote)),
    check('festival_days_grid', sql`(${t.gridFrom} IS NULL OR ${t.gridFrom} BETWEEN 0 AND ${sql.raw(String(LIMITS.dayMinutes - 1))})
      AND (${t.gridUntil} IS NULL OR ${t.gridUntil} BETWEEN 1 AND ${sql.raw(String(LIMITS.gridUntil))})
      AND (${t.gridFrom} IS NULL OR ${t.gridUntil} IS NULL OR ${t.gridUntil} > ${t.gridFrom})`),
  ],
})

/** One space shown on the timetable. A hidden column's performances, and a space with none, go under "Other venues". */
export const columns = defineTable('festival_columns', {
  festivalId: col.ref('festival_festivals'),
  spaceId: col.ref('core_spaces'),
  shortLabel: col.public(text('short_label')),
  colour: col.public(text('colour')),
  sort: col.internal(integer('sort').notNull()),
  shown: col.internal(integer('shown', { mode: 'boolean' }).notNull().default(true)),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  realm: 'operational',
  subject: 'none',
  extra: t => [
    primaryKey({ columns: [t.festivalId, t.spaceId] }),
    check('festival_columns_label', upTo(t.shortLabel, LIMITS.shortLabel)),
    check('festival_columns_colour', sql`${t.colour} IS NULL OR ${t.colour} GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]'`),
  ],
})

/**
 * One starred performance in a person's plan (PL-1 to PL-8). The performance is held without a
 * foreign key, so core may still remove one it just made; reads join it and the prune task tidies up.
 */
export const planEntries = defineTable('festival_plan_entries', {
  accountId: col.account('account_id', { role: 'subject' }),
  performanceId: col.internal(text('performance_id').notNull()),
  festivalId: col.ref('festival_festivals'),
  cameFrom: col.internal(text('came_from', { enum: PLAN_SOURCES }).notNull().default('star')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  realm: 'audience',
  onErasure: 'delete-row',
  extra: t => [
    primaryKey({ columns: [t.accountId, t.performanceId] }),
    index('festival_plan_entries_festival').on(t.festivalId, t.accountId),
    index('festival_plan_entries_performance').on(t.performanceId),
    check('festival_plan_entries_came_from', sql`${t.cameFrom} IN (${inList(PLAN_SOURCES)})`),
  ],
})

/** A hand-over note on a venue-day sheet (VD-5): added, never edited, pruned after the retention setting. */
export const dayNotes = defineTable('festival_day_notes', {
  id: col.id(),
  festivalId: col.ref('festival_festivals'),
  spaceId: col.ref('core_spaces'),
  operatingDay: col.localDate('operating_day').notNull(),
  body: col.internal(text('body').notNull()),
  authorId: col.account('author_id', { role: 'actor' }),
  createdAt: col.createdAt(),
}, {
  id: 'fdn',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('festival_day_notes_sheet').on(t.festivalId, t.spaceId, t.operatingDay, t.createdAt),
    check('festival_day_notes_body', sql`length(${t.body}) BETWEEN 1 AND ${sql.raw(String(LIMITS.noteBody))}`),
  ],
})

/** The works list of one production, often a drop-in exhibition (FE-10): made with its first work (WK-1). */
export const exhibitions = defineTable('festival_exhibitions', {
  id: col.id(),
  productionId: col.ref('core_productions'),
  worksFrom: col.timestamp('works_from'),
  showPrices: col.internal(integer('show_prices', { mode: 'boolean' }).notNull().default(true)),
  enquiries: col.internal(text('enquiries', { enum: ENQUIRIES }).notNull().default('none')),
  enquiriesEmail: col.public(text('enquiries_email')),
  orderBy: col.internal(text('order_by', { enum: ORDER_BY }).notNull().default('manual')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'exh',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('festival_exhibitions_production').on(t.productionId),
    check('festival_exhibitions_enquiries', sql`${t.enquiries} IN (${inList(ENQUIRIES)})`),
    check('festival_exhibitions_email', sql`${t.enquiries} != 'email' OR ${t.enquiriesEmail} IS NOT NULL`),
    check('festival_exhibitions_order_by', sql`${t.orderBy} IN (${inList(ORDER_BY)})`),
  ],
})

/** One work in an exhibition (FE-10, WK-1 to WK-9): its price is shown, never charged. */
export const works = defineTable('festival_works', {
  id: col.id(),
  exhibitionId: col.ref('festival_exhibitions'),
  title: col.public(text('title').notNull()),
  artistName: col.public(text('artist_name').notNull()),
  artistAccountId: col.account('artist_account_id', { role: 'subject', onMerge: 'alias', nullable: true }),
  medium: col.public(text('medium')),
  dimensions: col.public(text('dimensions')),
  year: col.public(integer('year')),
  description: col.public(text('description')),
  location: col.public(text('location')),
  sale: col.public(text('sale', { enum: SALE_STATES }).notNull().default('not-for-sale')),
  price: col.public(integer('price')),
  imageShown: col.internal(integer('image_shown', { mode: 'boolean' }).notNull().default(false)),
  imageCredit: col.public(text('image_credit')),
  state: col.internal(text('state', { enum: WORK_STATES }).notNull().default('draft')),
  sort: col.internal(integer('sort').notNull()),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'exw',
  realm: 'operational',
  subject: { account: 'artist_account_id', unlinked: 'staff' },
  extra: t => [
    index('festival_works_exhibition').on(t.exhibitionId, t.sort),
    index('festival_works_artist').on(t.artistAccountId).where(sql`${t.artistAccountId} IS NOT NULL`),
    check('festival_works_title', sql`length(${t.title}) BETWEEN 1 AND ${sql.raw(String(LIMITS.workTitle))}`),
    check('festival_works_artist_name', sql`length(${t.artistName}) BETWEEN 1 AND ${sql.raw(String(LIMITS.workTitle))}`),
    check('festival_works_medium', upTo(t.medium, LIMITS.workMedium)),
    check('festival_works_dimensions', upTo(t.dimensions, LIMITS.workDimensions)),
    check('festival_works_description', upTo(t.description, LIMITS.workDescription)),
    check('festival_works_location', upTo(t.location, LIMITS.workLocation)),
    check('festival_works_image_credit', upTo(t.imageCredit, LIMITS.workMedium)),
    check('festival_works_year', sql`${t.year} IS NULL OR ${t.year} BETWEEN ${sql.raw(String(LIMITS.yearFrom))} AND ${sql.raw(String(LIMITS.yearTo))}`),
    check('festival_works_sale', sql`${t.sale} IN (${inList(SALE_STATES)})`),
    check('festival_works_price', sql`(${t.price} IS NULL OR ${t.price} >= 0) AND (${t.sale} != 'for-sale' OR ${t.state} = 'draft' OR ${t.price} IS NOT NULL)`),
    check('festival_works_state', sql`${t.state} IN (${inList(WORK_STATES)})`),
  ],
})

export const tables = { festivals, days, columns, planEntries, dayNotes, exhibitions, works }
