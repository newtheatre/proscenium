// Companies' action on forms.outcome-action (CO-15, rule E1): a hire enquiry sent through a form
// becomes a `hire` engagement in `enquiry`. The organisation is found by its exact name among
// unarchived companies or made; with no organisation, the person is a private hirer (G7). The person
// becomes the company's contact by their address (G2). Forms runs this once and commits it with the
// mark that it ran; the engagement's source_ref is the response, so a repeat finds the first.
// Companies imports nothing from forms: the shapes below are the point's contract.
import { first, newId, nowMs } from '#kit'
import type { Actor, UnitOfWork, UnitView } from '#kit'
import { findOrCreateAccount } from '#modules/core'
import { LIMITS, RECEIVES } from '../../../shared/companies'
import { createCompany, requireCompany } from '../../companies'
import type { Company } from '../../companies'
import { addContact, isLiveContact } from '../../contacts'
import { openEngagement } from '../../engagements'

interface Answer { value: unknown, text: string }
interface Call { runId: string, input: Record<string, Answer | undefined>, response: { id: string, reference: string }, actorId: string | null, at: number }

const SYSTEM: Actor = { kind: 'system' }
const words = (answer: Answer | undefined, most: number) => answer?.text.trim().slice(0, most) || null

/** The organisation named, or a private hirer for the person (G7). */
async function hirer(unit: UnitOfWork, organisation: string | null, person: { accountId: string, name: string }): Promise<Company> {
  if (organisation) {
    const found = await first<{ id: string }>('SELECT id FROM companies_companies WHERE lower(name) = lower(?) AND archived_at IS NULL AND merged_into_id IS NULL', organisation)
    if (found) return requireCompany(found.id)
    const id = await createCompany(unit, SYSTEM, { name: organisation })
    return { id, name: organisation, publicName: null, archivedAt: null }
  }
  const id = newId('cpy')
  const at = nowMs()
  unit.add({
    sql: 'INSERT INTO companies_companies (id, name, name_key, individual, individual_account_id, data_class, created_at, updated_at) VALUES (?, ?, \'\', 1, ?, \'personal\', ?, ?)',
    params: [id, person.name, person.accountId, at, at],
  })
  return { id, name: person.name, publicName: null, archivedAt: null }
}

async function reading(call: Omit<Call, 'runId'>): Promise<{ skipped: string } | { name: string, email: string, organisation: string | null, title: string }> {
  const name = words(call.input.name, LIMITS.personName)
  const email = words(call.input.email, LIMITS.email)
  if (!name || !email) return { skipped: 'No hire enquiry was made: the response gives no name or no email address. Add it in Companies by hand.' }
  const organisation = words(call.input.organisation, LIMITS.name)
  return { name, email, organisation, title: words(call.input.what, LIMITS.title) ?? `Hire enquiry ${call.response.reference}` }
}

export default {
  key: 'companies.hire-enquiry',
  label: 'companies.forms.hire-enquiry.label',
  inputs: [
    { key: 'name', label: 'companies.forms.hire-enquiry.name', required: true, types: ['text.short'] },
    { key: 'email', label: 'companies.forms.hire-enquiry.email', required: true, types: ['email'] },
    { key: 'organisation', label: 'companies.forms.hire-enquiry.organisation', types: ['text.short'] },
    { key: 'what', label: 'companies.forms.hire-enquiry.what', types: ['text.short', 'text.long'] },
  ],

  async preview(call: Omit<Call, 'runId'>) {
    const found = await reading(call)
    if ('skipped' in found) return { lines: [], blocked: found.skipped.replace(/^No hire enquiry was made: /, 'No hire enquiry will be made: ') }
    return {
      lines: [
        { label: 'companies.forms.hire-enquiry.preview.engagement', value: found.title },
        { label: 'companies.forms.hire-enquiry.preview.company', value: found.organisation ?? `${found.name} (private hirer)` },
        { label: 'companies.forms.hire-enquiry.preview.contact', value: `${found.name}, ${found.email}` },
      ],
    }
  },

  async run(unit: UnitView, call: Call): Promise<{ skipped: string } | { record: [string, string] }> {
    const repeat = await first<{ id: string }>('SELECT id FROM companies_engagements WHERE source_ref = ?', `forms:${call.response.id}`)
    if (repeat) return { record: ['companies.engagement', repeat.id] }
    const found = await reading(call)
    if ('skipped' in found) return found
    const u = unit as unknown as UnitOfWork
    const account = await findOrCreateAccount(u, { address: found.email, name: found.name, origin: 'guest' })
    const { accountId } = account
    const company = await hirer(u, found.organisation, { accountId, name: found.name })
    if (!(await isLiveContact(company.id, accountId))) await addContact(u, SYSTEM, company, { accountId, receives: [...RECEIVES], known: account })
    const engagementId = await openEngagement(u, SYSTEM, company, { kind: 'hire', title: found.title })
    u.add({ sql: 'UPDATE companies_engagements SET source_ref = ? WHERE id = ?', params: [`forms:${call.response.id}`, engagementId] }).expect(1)
    return { record: ['companies.engagement', engagementId] }
  },
}
