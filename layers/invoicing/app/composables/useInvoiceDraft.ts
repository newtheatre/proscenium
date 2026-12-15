// A draft invoice as its editor holds it: who it is to, its lines, and the figures the server will
// work out (the shared arithmetic, so the screen and the server agree to the penny).
import { lineTax } from '../../shared/invoices'
import type { PartyKind } from '../utils/invoicingParty'
import type { DraftChoices, LineForm, SavedLineBase } from './useDraftLines'

export type DraftLineForm = LineForm
export interface DraftForm {
  partyKind: PartyKind
  accountId: string | undefined
  companyId: string | undefined
  billToName: string
  billToAddress: string
  billToEmail: string
  taxNumber: string
  reference: string
  suppliedOn: string
  notes: string
  internalNote: string
  lines: DraftLineForm[]
}
export interface SavedDraft {
  partyModule: string | null
  partyId: string | null
  billToName: string | null
  billToAddress: string
  billToEmail: string | null
  taxNumber: string
  reference: string
  suppliedOn: string | null
  notes: string
  internalNote: string
}
export type SavedLine = SavedLineBase

export type DraftBody = ReturnType<ReturnType<typeof useInvoiceDraft>['body']>

export function useInvoiceDraft(choices: Ref<DraftChoices | null | undefined>) {
  const { blank: blankLine, fromSaved, rateOf, netOf, sum, lineBody, lineNeeds } = useDraftLines(choices)
  const form = reactive<DraftForm>({ partyKind: 'one-off', accountId: undefined, companyId: undefined, billToName: '', billToAddress: '', billToEmail: '', taxNumber: '', reference: '', suppliedOn: '', notes: '', internalNote: '', lines: [blankLine()] })
  const { addLine, removeLine, restore } = useLineList(form, blankLine)

  function load(saved: SavedDraft, lines: SavedLine[]) {
    Object.assign(form, {
      ...partyFromSaved(saved),
      billToName: saved.billToName ?? '',
      billToAddress: saved.billToAddress,
      billToEmail: saved.billToEmail ?? '',
      taxNumber: saved.taxNumber,
      reference: saved.reference,
      suppliedOn: saved.suppliedOn ?? '',
      notes: saved.notes,
      internalNote: saved.internalNote,
      lines: restore(lines, fromSaved),
    })
  }

  const worked = computed(() => form.lines.map((l) => {
    const netMinor = netOf(l)
    return { netMinor, taxMinor: choices.value?.registered ? lineTax(netMinor, rateOf(l.taxCode)) : 0 }
  }))
  const totals = computed(() => sum(worked.value))

  /** The body the server takes: a one-off party by name, a person's account or a company. */
  function body() {
    const optional = (s: string) => s.trim() || undefined
    return {
      party: partyBody(form),
      billToName: optional(form.billToName),
      billToAddress: form.billToAddress.trim(),
      billToEmail: optional(form.billToEmail) ?? null,
      taxNumber: form.taxNumber.trim(),
      reference: form.reference.trim(),
      suppliedOn: form.suppliedOn || null,
      notes: form.notes.trim(),
      internalNote: form.internalNote.trim(),
      lines: form.lines.map(l => ({ ...lineBody(l), ...(choices.value?.registered && l.taxCode ? { taxCode: l.taxCode } : {}) })),
    }
  }

  /** Each empty required box, named as UForm names its field. */
  function missing(): { name: string, message: string }[] {
    return [
      ...partyNeeds(form),
      ...lineNeeds(form.lines),
    ]
  }
  return { form, worked, totals, load, addLine, removeLine, body, missing }
}
