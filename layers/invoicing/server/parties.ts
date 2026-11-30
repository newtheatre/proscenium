// A party's standing terms (IE-29): set once on the company's or the person's page and read wherever
// an invoice to them is drafted or falls due. A party with no row uses the theatre's settings.
import { z } from 'zod'
import { can, first, newId, nowMs, refuse, useSetting, type Actor, type UnitView } from '#kit'
import { listTaxCodes } from '#modules/finance'
import { contributed } from './contributed'
import { expenseAccounts } from './expense-accounts'
import type { Counterparty } from './points/counterparty'

export type PartyModule = 'companies' | 'core'

/** The party's module from a path: a company, or a person's account. */
export function partyModuleOf(value: string | undefined): PartyModule {
  if (value !== 'companies' && value !== 'core') refuse('core.not-found', 'There is no such kind of party.', { status: 404 })
  return value as PartyModule
}

export const partyFields = z.object({
  termsDays: z.number().int().min(0).max(120).nullable(), // not-policy: the column's bound
  standingReference: z.string().trim().max(60), // not-policy: the column's bound
  defaultTaxCode: z.string().min(1).max(32).nullable(), // not-policy: Finance's code length
  defaultAccountId: z.string().min(1).nullable().default(null),
  sendReminders: z.boolean(),
  address: z.string().trim().max(400).default(''), // not-policy: the column's bound
  note: z.string().trim().max(500), // not-policy: the column's bound
}).strict()

export interface PartyTerms { termsDays: number | null, standingReference: string, defaultTaxCode: string | null, defaultAccountId: string | null, sendReminders: boolean, address: string, note: string }

const NONE: PartyTerms = { termsDays: null, standingReference: '', defaultTaxCode: null, defaultAccountId: null, sendReminders: true, address: '', note: '' }

/** The party's terms, or the theatre's defaults when it has none of its own. */
export async function partyTerms(module: string | null, id: string | null): Promise<PartyTerms> {
  if (!module || !id) return NONE
  const row = await first<Omit<PartyTerms, 'sendReminders'> & { sendReminders: number }>(`SELECT terms_days AS termsDays, standing_reference AS standingReference,
    default_tax_code AS defaultTaxCode, default_account_id AS defaultAccountId, send_reminders AS sendReminders, address, note FROM invoicing_parties WHERE party_module = ? AND party_id = ?`, module, id)
  return row ? { ...row, sendReminders: row.sendReminders === 1 } : NONE
}

/** Refuses a party that does not exist: a company Companies keeps, or a live account. */
async function requireParty(module: PartyModule, id: string): Promise<void> {
  const found = module === 'companies'
    ? await (await contributed<Counterparty>('invoicing.counterparty', 'companies'))?.details(id)
    : await first('SELECT 1 AS found FROM core_accounts WHERE id = ? AND merged_into_id IS NULL AND anonymised_at IS NULL', id)
  if (!found) refuse('core.not-found', 'There is no such company or person.', { status: 404 })
}

/** Sets a party's terms, made on first save (IE-29). A VAT code is kept only while the theatre is registered. */
export async function saveParty(unit: UnitView, module: PartyModule, id: string, input: z.infer<typeof partyFields>): Promise<void> {
  await requireParty(module, id)
  const registered = await useSetting('finance.tax.registered') === true
  const codes = new Set((await listTaxCodes({ activeOnly: true })).map(c => c.code))
  if (input.defaultTaxCode && (!registered || !codes.has(input.defaultTaxCode)))
    refuse('invoicing.party.tax-code', 'Choose one of the VAT rates.', { status: 422, fields: { defaultTaxCode: 'invoicing.party.tax-code' } })
  if (input.defaultAccountId && !(await expenseAccounts()).some(a => a.id === input.defaultAccountId))
    refuse('invoicing.party.account', 'Choose one of the expense accounts bills post to.', { status: 422, fields: { defaultAccountId: 'invoicing.party.account' } })
  const before = await first<{ id: string }>('SELECT id FROM invoicing_parties WHERE party_module = ? AND party_id = ?', module, id)
  const rowId = before?.id ?? newId('ivp')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO invoicing_parties (id, party_module, party_id, account_id, terms_days, standing_reference, default_tax_code, default_account_id, send_reminders, address, note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (party_module, party_id) DO UPDATE SET terms_days = excluded.terms_days,
      standing_reference = excluded.standing_reference, default_tax_code = excluded.default_tax_code, default_account_id = excluded.default_account_id,
      send_reminders = excluded.send_reminders, address = excluded.address, note = excluded.note, updated_at = excluded.updated_at`,
    params: [rowId, module, id, module === 'core' ? id : null, input.termsDays, input.standingReference, input.defaultTaxCode, input.defaultAccountId, input.sendReminders ? 1 : 0,
      module === 'core' ? input.address : '', input.note, at, at],
  })
  unit.audit({ action: before ? 'update' : 'create', record: ['invoicing.party', rowId], detail: { partyModule: module, termsDays: input.termsDays, sendReminders: input.sendReminders, defaultTaxCode: input.defaultTaxCode, defaultAccountId: input.defaultAccountId } })
}

/** What the party's tab shows: its terms, the theatre's for comparison, and the VAT rates while registered. */
export async function partyScreen(actor: Actor, module: PartyModule, id: string) {
  await requireParty(module, id)
  const registered = await useSetting('finance.tax.registered') === true
  return {
    terms: await partyTerms(module, id),
    person: module === 'core',
    theatreTermsDays: await useSetting('invoicing.terms.days') as number,
    taxCodes: registered ? (await listTaxCodes({ activeOnly: true })).map(c => ({ code: c.code, label: c.label, rateBp: c.rateBasisPoints })) : [],
    expenseAccounts: await expenseAccounts(),
    canChange: (await can(actor, 'invoicing.invoice.draft')).allowed,
  }
}
