// Licences (part 3, PD-21 and PD-22): each right a production needs, through its life cycle. Three
// states count as secured; terms are checked against the performances on every read, and only warn.
import { z } from 'zod'
import { all, can, first, newId, nowMs, refuse, today, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { getProduction } from '#modules/core'
import { FEE_BASES, LICENCE_KINDS, LICENCE_MOVES, NOT_NEEDED_REASONS, RECORDING, RIGHTS_LIMITS, ROYALTY_MEASURES, isSecured } from '../shared/rights'
import type { LicenceListRow, LicenceRow, LicenceState, RightsPage } from '../shared/rights'
import { setsFrom } from './patch'
import { feesByLicence, feesOnGrant, withdrawFees } from './licence-fees'
import { materialsByLicence } from './licence-materials'
import { estimateOf } from './licence-return'
import { termWarnings } from './licence-terms'

const text = (max: number) => z.string().trim().max(max).transform(v => v || null).nullable().optional()
const count = z.number().int().min(1).nullable().optional()

const terms = {
  reference: text(RIGHTS_LIMITS.reference),
  performancesLicensed: count,
  licensedFrom: z.iso.date().nullable().optional(),
  licensedTo: z.iso.date().nullable().optional(),
  capacityLimit: count,
  restrictions: text(RIGHTS_LIMITS.restrictions),
  billingWording: text(RIGHTS_LIMITS.billing),
  billingNote: text(RIGHTS_LIMITS.billing),
  recording: z.enum(RECORDING).optional(),
  feeBasis: z.enum(FEE_BASES).optional(),
  flatMinor: z.number().int().min(0).nullable().optional(),
  royaltyBp: z.number().int().min(1).max(5000).nullable().optional(), // not-policy: the column's range, half of the takings
  minimumMinor: z.number().int().min(0).nullable().optional(),
  royaltyMeasure: z.enum(ROYALTY_MEASURES).nullable().optional(),
}
const dates = (v: { licensedFrom?: string | null, licensedTo?: string | null }) => !v.licensedFrom || !v.licensedTo || v.licensedTo >= v.licensedFrom
const DATES = { path: ['licensedTo'], message: 'The end cannot be before the start.' }

export const licenceInput = z.object({
  workTitle: z.string().trim().min(1).max(RIGHTS_LIMITS.workTitle),
  authors: text(RIGHTS_LIMITS.authors),
  kind: z.enum(LICENCE_KINDS).default('performance'),
  rightsHolderId: z.string().min(1).nullable().optional(),
  state: z.enum(['to-apply', 'not-needed', 'held-by-company']).default('to-apply'),
  notNeededReason: z.enum(NOT_NEEDED_REASONS).nullable().optional(),
  ...terms,
}).refine(dates, DATES).refine(v => v.state !== 'not-needed' || !!v.notNeededReason, { path: ['notNeededReason'], message: 'Say why no licence is needed.' })

export const licencePatch = z.object({
  workTitle: z.string().trim().min(1).max(RIGHTS_LIMITS.workTitle).optional(),
  authors: text(RIGHTS_LIMITS.authors),
  kind: z.enum(LICENCE_KINDS).optional(),
  rightsHolderId: z.string().min(1).nullable().optional(),
  returnDueOn: z.iso.date().nullable().optional(),
  ...terms,
}).refine(dates, DATES)

export const moveInput = z.object({
  to: z.enum(LICENCE_MOVES),
  on: z.iso.date().optional(),
  reason: z.enum(NOT_NEEDED_REASONS).optional(),
  // When a flat fee falls due; the decision's date when left out.
  feeDueOn: z.iso.date().optional(),
})

type Row = Omit<LicenceRow, 'warnings'>
const SELECT = `SELECT l.id, l.production_id AS productionId, l.work_title AS workTitle, l.authors, l.kind, l.rights_holder_id AS rightsHolderId,
    h.name AS rightsHolderName, l.state, l.not_needed_reason AS notNeededReason, l.applied_on AS appliedOn, l.decided_on AS decidedOn,
    l.reference, l.performances_licensed AS performancesLicensed, l.licensed_from AS licensedFrom, l.licensed_to AS licensedTo,
    l.capacity_limit AS capacityLimit, l.restrictions, l.billing_wording AS billingWording, l.billing_note AS billingNote, l.recording,
    l.fee_basis AS feeBasis, l.flat_minor AS flatMinor, l.royalty_bp AS royaltyBp, l.minimum_minor AS minimumMinor,
    l.royalty_measure AS royaltyMeasure, l.currency, l.return_due_on AS returnDueOn, l.return_sent_on AS returnSentOn
  FROM productions_licences l LEFT JOIN productions_rights_holders h ON h.id = l.rights_holder_id`

export async function licencesOf(productionId: string): Promise<LicenceRow[]> {
  const rows = await all<Row>(`${SELECT} WHERE l.production_id = ? ORDER BY l.sort, l.created_at`, productionId)
  const [warn, fees, materials] = await Promise.all([termWarnings(productionId), feesByLicence(productionId), materialsByLicence(productionId)])
  return rows.map(r => ({ ...r, warnings: r.state === 'granted' ? warn(r) : [], fees: fees.get(r.id) ?? [], materials: materials.get(r.id) ?? [] }))
}

export async function requireLicence(id: string, productionId: string): Promise<LicenceRow> {
  const row = await first<Row>(`${SELECT} WHERE l.id = ? AND l.production_id = ?`, id, productionId)
  if (!row) refuse('core.not-found', 'There is no such licence on this production.', { status: 404 })
  const [fees, materials] = await Promise.all([feesByLicence(productionId), materialsByLicence(productionId)])
  return { ...row!, warnings: [], fees: fees.get(id) ?? [], materials: materials.get(id) ?? [] }
}

export async function rightsPage(actor: Actor, productionId: string): Promise<RightsPage> {
  const [production, licences, holders] = await Promise.all([
    getProduction(productionId),
    licencesOf(productionId),
    all<{ id: string, name: string }>('SELECT id, name FROM productions_rights_holders WHERE archived_at IS NULL ORDER BY name COLLATE NOCASE'),
  ])
  const canManage = !!(await can(actor, 'productions.licence.manage', ['core.production', productionId])).allowed
  return { productionKind: production.kind, secured: isSecured(licences.map(l => l.state)), licences, holders, canManage, today: await today() }
}

async function checkHolder(id: string | null | undefined): Promise<void> {
  if (id && !await first('SELECT 1 FROM productions_rights_holders WHERE id = ? AND archived_at IS NULL', id))
    refuse('productions.licence.holder', 'That rights holder does not exist or is archived.', { status: 422, fields: { rightsHolderId: 'Choose a rights holder.' } })
}

const COLUMNS = {
  workTitle: 'work_title', authors: 'authors', kind: 'kind', rightsHolderId: 'rights_holder_id', reference: 'reference',
  performancesLicensed: 'performances_licensed', licensedFrom: 'licensed_from', licensedTo: 'licensed_to', capacityLimit: 'capacity_limit',
  restrictions: 'restrictions', billingWording: 'billing_wording', billingNote: 'billing_note', recording: 'recording', feeBasis: 'fee_basis',
  flatMinor: 'flat_minor', royaltyBp: 'royalty_bp', minimumMinor: 'minimum_minor', royaltyMeasure: 'royalty_measure',
} as const

const changed = (unit: UnitView, licenceId: string, productionId: string, state: LicenceState) =>
  unit.announce('productions.licence.state-changed', { licenceId, productionId, state })

/** Part 3 "Add": to apply for, not needed with a reason, or held by the company on a visiting or hire production. */
export async function addLicence(unit: UnitView, actor: Actor, productionId: string, input: z.infer<typeof licenceInput>): Promise<string> {
  await checkHolder(input.rightsHolderId)
  if (input.state === 'held-by-company' && !['visiting', 'hire'].includes((await getProduction(productionId)).kind))
    refuse('productions.licence.held-by-company', 'Only a visiting company or a hire holds its own rights.', { status: 422, fields: { state: 'Choose another state.' } })
  const id = newId('plic')
  const at = nowMs()
  const { sets, params } = setsFrom(input, COLUMNS)
  const columns = sets.map(s => s.slice(0, s.indexOf(' ')))
  unit.add({
    sql: `INSERT INTO productions_licences (id, production_id, state, not_needed_reason, currency, created_by, created_at, updated_at, sort${columns.map(c => `, ${c}`).join('')})
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, coalesce((SELECT max(sort) FROM productions_licences WHERE production_id = ?), 0) + 1${columns.map(() => ', ?').join('')}`,
    params: [id, productionId, input.state, input.state === 'not-needed' ? input.notNeededReason : null, await useSetting('core.locale.currency') as string, actor.accountId ?? null, at, at, productionId, ...params],
  })
  unit.audit({ action: 'create', record: ['productions.licence', id], detail: { state: input.state } })
  changed(unit, id, productionId, input.state)
  return id
}

const returnDays = async () => Math.round((await useSetting('productions.rights.return-due-after') as number) / 86_400) // not-policy: seconds in a day

/** The default return date: the setting's days after the last performance's show day. */
async function returnDueFor(productionId: string): Promise<string | null> {
  const row = await first<{ due: string | null }>('SELECT date(max(operating_day), ?) AS due FROM core_performances WHERE production_id = ? AND state IN (\'scheduled\', \'completed\')', `+${await returnDays()} days`, productionId)
  return row?.due ?? null
}

/** A royalty return falls due the setting's days after the last performance, unless a date was typed. */
export async function redateReturns(unit: UnitView, productionId: string): Promise<void> {
  const days = await returnDays()
  unit.add({
    sql: `UPDATE productions_licences SET return_due_on = (SELECT date(max(operating_day), ?) FROM core_performances
            WHERE production_id = productions_licences.production_id AND state IN ('scheduled', 'completed')), updated_at = ?
          WHERE production_id = ? AND return_due_pinned = 0 AND return_sent_on IS NULL AND state = 'granted' AND fee_basis IN ('per-performance', 'royalty', 'royalty-with-minimum')`,
    params: [`+${days} days`, nowMs(), productionId],
  })
  unit.audit({ action: 'update', record: ['core.production', productionId], detail: { licences: 'returns-redated' } })
}

export async function changeLicence(unit: UnitView, licence: LicenceRow, patch: z.infer<typeof licencePatch>): Promise<void> {
  await checkHolder(patch.rightsHolderId)
  const merged = { ...licence, ...patch }
  if (licence.state === 'granted') checkFees(merged)
  const { sets, params } = setsFrom(patch, COLUMNS)
  if (patch.returnDueOn !== undefined) {
    sets.push('return_due_on = ?', 'return_due_pinned = ?')
    params.push(patch.returnDueOn, patch.returnDueOn ? 1 : 0)
  }
  if (!sets.length) return
  unit.add({ sql: `UPDATE productions_licences SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`, params: [...params, nowMs(), licence.id] }).expect(1)
  unit.audit({ action: 'update', record: ['productions.licence', licence.id], detail: { fields: Object.keys(patch) } })
  if (licence.state === 'granted') await redateReturns(unit, licence.productionId)
}

/** The fee columns the basis needs (part 2's checks), refused by name rather than by the database. */
function checkFees(l: Pick<LicenceRow, 'feeBasis' | 'flatMinor' | 'royaltyBp' | 'royaltyMeasure' | 'minimumMinor'>): void {
  const fields: Record<string, string> = {}
  if ((l.feeBasis === 'flat' || l.feeBasis === 'per-performance') && l.flatMinor == null) fields.flatMinor = 'Give the fee.'
  if (l.feeBasis === 'royalty' || l.feeBasis === 'royalty-with-minimum') {
    if (l.royaltyBp == null) fields.royaltyBp = 'Give the royalty.'
    if (!l.royaltyMeasure) fields.royaltyMeasure = 'Choose the figure the royalty is a share of.'
  }
  if (l.feeBasis === 'royalty-with-minimum' && l.minimumMinor == null) fields.minimumMinor = 'Give the minimum.'
  if (Object.keys(fields).length) refuse('productions.licence.fees', 'The fee does not match its basis.', { status: 422, fields })
}

const MOVES: Record<z.infer<typeof moveInput>['to'], { from: LicenceState[], to: LicenceState, set: string, needs?: 'on' | 'reason' }> = {
  'apply': { from: ['to-apply', 'refused'], to: 'applied', set: 'applied_on = ?, decided_on = NULL', needs: 'on' },
  'grant': { from: ['to-apply', 'applied'], to: 'granted', set: 'applied_on = coalesce(applied_on, ?), decided_on = ?', needs: 'on' },
  'refuse': { from: ['applied'], to: 'refused', set: 'decided_on = ?', needs: 'on' },
  'withdraw': { from: ['to-apply', 'applied', 'granted', 'refused', 'held-by-company'], to: 'withdrawn', set: '' },
  'not-needed': { from: ['to-apply'], to: 'not-needed', set: 'not_needed_reason = ?', needs: 'reason' },
}

/** One step of the life cycle, claimed on the state it starts from so two presses record one. */
export async function moveLicence(unit: UnitView, licence: LicenceRow, input: z.infer<typeof moveInput>): Promise<LicenceState> {
  const move = MOVES[input.to]
  const value = move.needs === 'on' ? input.on : move.needs === 'reason' ? input.reason : undefined
  if (move.needs && !value) refuse('productions.licence.needs', move.needs === 'on' ? 'Give the date.' : 'Say why no licence is needed.', { status: 422, fields: { [move.needs]: 'Required.' } })
  if (move.to === 'granted') checkFees(licence)
  const sets = [`state = '${move.to}'`, ...(move.set ? [move.set] : [])].join(', ')
  unit.add({
    sql: `UPDATE productions_licences SET ${sets}, updated_at = ? WHERE id = ? AND state IN (${move.from.map(s => `'${s}'`).join(', ')})`,
    params: [...(value ? (move.to === 'granted' ? [value, value] : [value]) : []), nowMs(), licence.id],
  }).expect(1, { code: 'productions.licence.state', reason: 'The licence is not in a state that allows this.', remedy: 'Refresh the page to see where it stands.' })
  unit.audit({ action: 'update', record: ['productions.licence', licence.id], detail: { state: move.to } })
  changed(unit, licence.id, licence.productionId, move.to)
  if (move.to === 'granted') {
    await redateReturns(unit, licence.productionId)
    const granted = { ...licence, state: move.to, returnDueOn: licence.returnDueOn ?? await returnDueFor(licence.productionId) }
    feesOnGrant(unit, granted, { dueOn: input.feeDueOn ?? input.on!, estimateMinor: await estimateOf(granted) })
  }
  if (move.to === 'withdrawn') await withdrawFees(unit, licence)
  return move.to
}

/** S7: every licence across productions, those needing action first. */
export async function allLicences(filter: { state?: LicenceState, returnDue?: boolean }): Promise<LicenceListRow[]> {
  return all<LicenceListRow>(
    `SELECT l.id, l.production_id AS productionId, p.title AS productionTitle, l.work_title AS workTitle, h.name AS rightsHolderName,
       l.state, l.return_due_on AS returnDueOn, l.return_sent_on AS returnSentOn
     FROM productions_licences l JOIN core_productions p ON p.id = l.production_id LEFT JOIN productions_rights_holders h ON h.id = l.rights_holder_id
     WHERE (? IS NULL OR l.state = ?) AND (? = 0 OR (l.return_due_on IS NOT NULL AND l.return_sent_on IS NULL))
     ORDER BY l.state IN ('granted', 'not-needed', 'held-by-company', 'withdrawn'), l.return_due_on IS NULL, l.return_due_on, p.title COLLATE NOCASE, l.sort`,
    filter.state ?? null, filter.state ?? null, filter.returnDue ? 1 : 0)
}
