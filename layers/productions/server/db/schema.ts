// Productions (third round, spec 4), part 2: the team. Positions are the theatre's list of jobs, each in
// a core.department term; a team member is one person in one position on one production, kept after
// they leave so the team's history stays. Tasks, rights and show reports add their tables with their stories.
import { integer, text, check, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'

export const positions = defineTable('productions_positions', {
  id: col.id(),
  name: col.public(text('name').notNull()),
  departmentTermId: col.ref('core_terms'),
  lead: col.internal(integer('lead', { mode: 'boolean' }).notNull().default(false)),
  creditRole: col.public(text('credit_role')),
  creditSectionTermId: col.ref('core_terms', { nullable: true }),
  perCharacter: col.internal(integer('per_character', { mode: 'boolean' }).notNull().default(false)),
  // core.requirement refs a holder should meet (PD-42), such as training:<competency id>.
  requirements: col.internal(text('requirements', { mode: 'json' }).notNull().$type<string[]>().default(sql`'[]'`)),
  sort: col.internal(integer('sort').notNull().default(0)),
  // The seed's key, so switching the module on again adds nothing twice.
  seedKey: col.internal(text('seed_key')),
  archivedAt: col.timestamp('archived_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'ppos',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('productions_positions_name').on(t.name).where(sql`archived_at IS NULL`),
    uniqueIndex('productions_positions_seed').on(t.seedKey),
    check('productions_positions_name_length', sql`length(${t.name}) BETWEEN 1 AND 60`),
    check('productions_positions_credit_role', sql`${t.creditRole} IS NULL OR length(${t.creditRole}) BETWEEN 1 AND 120`),
    check('productions_positions_requirements', sql`json_array_length(${t.requirements}) <= 5`),
  ],
})

export const teamMembers = defineTable('productions_team_members', {
  id: col.id(),
  productionId: col.ref('core_productions'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'alias' }),
  positionId: col.ref('productions_positions'),
  characterName: col.public(text('character_name')),
  joinedOn: col.localDate('joined_on').notNull(),
  leftOn: col.localDate('left_on'),
  // Not a reference: core may delete the credit, and the team row must survive it (PD-09 re-creates it).
  creditId: col.internal(text('credit_id')),
  shareContact: col.internal(integer('share_contact', { mode: 'boolean' }).notNull().default(false)),
  addedBy: col.account('added_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
}, {
  id: 'ptm',
  realm: 'members',
  subject: 'account_id',
  extra: t => [
    uniqueIndex('productions_team_members_current').on(t.productionId, t.accountId, t.positionId).where(sql`left_on IS NULL`),
    index('productions_team_members_account').on(t.accountId, t.leftOn),
    index('productions_team_members_production').on(t.productionId),
    check('productions_team_members_character', sql`${t.characterName} IS NULL OR length(${t.characterName}) BETWEEN 1 AND 120`),
    check('productions_team_members_left', sql`${t.leftOn} IS NULL OR ${t.leftOn} >= ${t.joinedOn}`),
  ],
})

export const tables = { positions, teamMembers }
