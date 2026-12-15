// Who an invoice or bill is with (IE-29): a person with an account, a company Companies keeps, or a
// name typed here. The editors share these so a saved party reads back the way it was chosen.
export type PartyKind = 'one-off' | 'account' | 'company'
export interface PartyChoice { partyKind: PartyKind, accountId: string | undefined, companyId: string | undefined }

/** The editor's choice from a saved document's party columns. */
export function partyFromSaved(saved: { partyModule: string | null, partyId: string | null }): PartyChoice {
  const id = saved.partyId ?? undefined
  if (saved.partyModule === 'core') return { partyKind: 'account', accountId: id, companyId: undefined }
  if (saved.partyModule === 'companies') return { partyKind: 'company', accountId: undefined, companyId: id }
  return { partyKind: 'one-off', accountId: undefined, companyId: undefined }
}

/** The party the server takes. */
export function partyBody(form: PartyChoice) {
  if (form.partyKind === 'account') return { kind: 'account' as const, accountId: form.accountId ?? '' }
  if (form.partyKind === 'company') return { kind: 'company' as const, companyId: form.companyId ?? '' }
  return { kind: 'one-off' as const }
}

/** The box that must be filled for the choice: the person, the company, or the name. */
export function partyNeeds(form: PartyChoice & { billToName: string }) {
  if (form.partyKind === 'account') return needs({ accountId: form.accountId })
  if (form.partyKind === 'company') return needs({ companyId: form.companyId })
  return needs({ billToName: form.billToName.trim() })
}

/** The party as the server names it, or null for a typed name. */
export function partyRef(form: PartyChoice): { module: string, id: string } | null {
  if (form.partyKind === 'account' && form.accountId) return { module: 'core', id: form.accountId }
  if (form.partyKind === 'company' && form.companyId) return { module: 'companies', id: form.companyId }
  return null
}
