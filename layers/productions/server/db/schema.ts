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

const KINDS = sql`'own', 'visiting', 'hire', 'event'`
const ANCHORS = sql`'created', 'first-performance', 'last-performance'`

export const templates = defineTable('productions_templates', {
  id: col.id(),
  name: col.internal(text('name').notNull()),
  description: col.internal(text('description')),
  // Applied by itself to a new production of this kind (PD-12).
  defaultForKind: col.internal(text('default_for_kind')),
  seedKey: col.internal(text('seed_key')),
  archivedAt: col.timestamp('archived_at'),
  createdBy: col.account('created_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'ptpl',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('productions_templates_default').on(t.defaultForKind).where(sql`default_for_kind IS NOT NULL AND archived_at IS NULL`),
    uniqueIndex('productions_templates_seed').on(t.seedKey),
    check('productions_templates_name', sql`length(${t.name}) BETWEEN 1 AND 80`),
    check('productions_templates_description', sql`${t.description} IS NULL OR length(${t.description}) <= 500`),
    check('productions_templates_kind', sql`${t.defaultForKind} IS NULL OR ${t.defaultForKind} IN (${KINDS})`),
  ],
})

export const templateItems = defineTable('productions_template_items', {
  id: col.id(),
  templateId: col.ref('productions_templates'),
  kind: col.internal(text('kind').notNull()),
  title: col.internal(text('title').notNull()),
  detail: col.internal(text('detail')),
  departmentTermId: col.ref('core_terms', { nullable: true }),
  ownerPositionId: col.ref('productions_positions', { nullable: true }),
  anchor: col.internal(text('anchor').notNull()),
  offsetDays: col.internal(integer('offset_days').notNull().default(0)),
  closesWhen: col.internal(text('closes_when')),
  sort: col.internal(integer('sort').notNull().default(0)),
}, {
  id: 'ptpi',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('productions_template_items_template').on(t.templateId, t.sort),
    check('productions_template_items_kind', sql`${t.kind} IN ('task', 'milestone')`),
    check('productions_template_items_title', sql`length(${t.title}) BETWEEN 1 AND 120`),
    check('productions_template_items_detail', sql`${t.detail} IS NULL OR length(${t.detail}) <= 1000`),
    check('productions_template_items_anchor', sql`${t.anchor} IN (${ANCHORS})`),
    check('productions_template_items_offset', sql`${t.offsetDays} BETWEEN -365 AND 365`),
  ],
})

export const tasks = defineTable('productions_tasks', {
  id: col.id(),
  productionId: col.ref('core_productions'),
  templateItemId: col.ref('productions_template_items', { nullable: true }),
  kind: col.internal(text('kind').notNull()),
  title: col.internal(text('title').notNull()),
  detail: col.freeText(text('detail')),
  departmentTermId: col.ref('core_terms', { nullable: true }),
  ownerPositionId: col.ref('productions_positions', { nullable: true }),
  ownerAccountId: col.account('owner_account_id', { role: 'actor', onMerge: 'alias', nullable: true }),
  dueOn: col.localDate('due_on'),
  duePinned: col.internal(integer('due_pinned', { mode: 'boolean' }).notNull().default(false)),
  state: col.internal(text('state').notNull().default('open')),
  closesWhen: col.internal(text('closes_when')),
  closedByRule: col.internal(integer('closed_by_rule', { mode: 'boolean' }).notNull().default(false)),
  // The licence, call or document that closed it, so its going away reopens the right task.
  ruleSourceId: col.internal(text('rule_source_id')),
  doneAt: col.timestamp('done_at'),
  doneBy: col.account('done_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  notNeededReason: col.freeText(text('not_needed_reason')),
  sort: col.internal(integer('sort').notNull().default(0)),
  // Whoever wrote the task's words: the subject, so erasing them redacts what they wrote.
  createdBy: col.account('created_by', { role: 'subject', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
}, {
  id: 'ptsk',
  realm: 'operational',
  subject: { account: 'created_by', unlinked: 'staff' },
  extra: t => [
    index('productions_tasks_production').on(t.productionId, t.state, t.dueOn),
    index('productions_tasks_owner').on(t.ownerAccountId, t.state),
    uniqueIndex('productions_tasks_from_item').on(t.productionId, t.templateItemId),
    check('productions_tasks_kind', sql`${t.kind} IN ('task', 'milestone')`),
    check('productions_tasks_title', sql`length(${t.title}) BETWEEN 1 AND 120`),
    check('productions_tasks_detail', sql`${t.detail} IS NULL OR length(${t.detail}) <= 2000`),
    check('productions_tasks_state', sql`${t.state} IN ('open', 'done', 'not-needed')`),
    check('productions_tasks_done', sql`(${t.state} = 'done') = (${t.doneAt} IS NOT NULL)`),
    check('productions_tasks_not_needed', sql`(${t.state} = 'not-needed') = (${t.notNeededReason} IS NOT NULL)`),
    check('productions_tasks_reason', sql`${t.notNeededReason} IS NULL OR length(${t.notNeededReason}) BETWEEN 1 AND 200`),
    check('productions_tasks_one_owner', sql`${t.ownerPositionId} IS NULL OR ${t.ownerAccountId} IS NULL`),
  ],
})

export const tables = { positions, teamMembers, templates, templateItems, tasks }
