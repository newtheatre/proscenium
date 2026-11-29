// A draft invoice as its editor holds it: who it is to, its lines, and the figures the server will
// work out (the shared arithmetic, so the screen and the server agree to the penny).
import { lineTax } from '../../shared/invoices'
import type { DraftChoices, LineForm, SavedLineBase } from './useDraftLines'

export type DraftLineForm = LineForm
export interface DraftForm {
  partyKind: 'account' | 'one-off'
  accountId: string | undefined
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
  const form = reactive<DraftForm>({ partyKind: 'one-off', accountId: undefined, billToName: '', billToAddress: '', billToEmail: '', taxNumber: '', reference: '', suppliedOn: '', notes: '', internalNote: '', lines: [blankLine()] })
  const { addLine, removeLine, restore } = useLineList(form, blankLine)

  function load(saved: SavedDraft, lines: SavedLine[]) {
    Object.assign(form, {
      partyKind: saved.partyModule === 'core' ? 'account' : 'one-off',
      accountId: saved.partyModule === 'core' ? saved.partyId ?? undefined : undefined,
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

  /** The body the server takes: a one-off party by name, or a person's account. */
  function body() {
    const optional = (s: string) => s.trim() || undefined
    return {
      party: form.partyKind === 'account' ? { kind: 'account' as const, accountId: form.accountId ?? '' } : { kind: 'one-off' as const },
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
      ...(form.partyKind === 'account' ? needs({ accountId: form.accountId }) : needs({ billToName: form.billToName.trim() })),
      ...lineNeeds(form.lines),
    ]
  }
  return { form, worked, totals, load, addLine, removeLine, body, missing }
}
