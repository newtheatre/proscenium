// A bill as its editor holds it: the supplier, their invoice's number and dates, and lines coded to
// expense accounts with the VAT typed from their invoice beside the figure the rate gives (rule I-43).
import { lineTax } from '../../shared/invoices'
import type { PartyKind } from '../utils/invoicingParty'
import type { DraftChoices, LineForm, SavedLineBase } from './useDraftLines'

export interface BudgetLineChoice { id: string, name: string, budgetName: string, remainingMinor: number, requests: { id: string, description: string, remainingMinor: number }[] }
export type BillChoices = Omit<DraftChoices, 'taxNumberSet'> & { budgetLines?: BudgetLineChoice[] }
export interface BillLineForm extends LineForm { taxMinor: number | null, budgetLineId: string | undefined, budgetRequestId: string | undefined }
export interface SavedBill { partyModule: string | null, partyId: string | null, billToName: string, number: string | null, issueOn: string | null, dueOn: string | null, taxNumber: string, internalNote: string }
export interface SavedBillLine extends SavedLineBase { taxMinor: number, budgetLineId: string | null, budgetRequestId: string | null }
export type BillBody = ReturnType<ReturnType<typeof useBillDraft>['body']>

const PENNY = 1 // not-policy: rule I-43 warns beyond a penny

/** What a supplier's new lines start on (IE-29): their default expense account and VAT rate. */
export interface PartyDefaults { defaultAccountId: string | null, defaultTaxCode: string | null }

export function useBillDraft(choices: Ref<BillChoices | null | undefined>, defaults: Ref<PartyDefaults | null | undefined> = ref(null)) {
  const { blank, fromSaved, rateOf, netOf, sum, lineBody, lineNeeds } = useDraftLines(choices)
  const blankLine = (): BillLineForm => ({
    ...blank(),
    accountId: defaults.value?.defaultAccountId ?? undefined,
    ...(defaults.value?.defaultTaxCode ? { taxCode: defaults.value.defaultTaxCode } : {}),
    taxMinor: null, budgetLineId: undefined, budgetRequestId: undefined,
  })
  const form = reactive({ partyKind: 'one-off' as PartyKind, accountId: undefined as string | undefined, companyId: undefined as string | undefined, billToName: '', supplierNumber: '', issueOn: '', dueOn: '', taxNumber: '', internalNote: '', lines: [blankLine()] })
  const { addLine, removeLine, restore } = useLineList(form, blankLine)
  // A supplier chosen with a default account fills it in on lines that have none yet.
  watch(defaults, (d) => {
    if (d?.defaultAccountId) for (const l of form.lines) l.accountId ??= d.defaultAccountId
  })

  function load(saved: SavedBill, lines: SavedBillLine[]) {
    Object.assign(form, {
      ...partyFromSaved(saved),
      billToName: saved.billToName,
      supplierNumber: saved.number ?? '',
      issueOn: saved.issueOn ?? '',
      dueOn: saved.dueOn ?? '',
      taxNumber: saved.taxNumber,
      internalNote: saved.internalNote,
      lines: restore(lines, l => ({
        ...fromSaved(l), taxMinor: choices.value?.registered ? l.taxMinor : null,
        budgetLineId: l.budgetLineId ?? undefined, budgetRequestId: l.budgetRequestId ?? undefined,
      })),
    })
  }

  /** Each line's net, the VAT its rate gives, the VAT that counts (typed, else the rate's) and whether they differ. */
  const worked = computed(() => form.lines.map((l) => {
    const netMinor = netOf(l)
    const rateMinor = choices.value?.registered ? lineTax(netMinor, rateOf(l.taxCode)) : 0
    const taxMinor = choices.value?.registered ? (l.taxMinor ?? rateMinor) : 0
    return { netMinor, rateMinor, taxMinor, differs: Math.abs(taxMinor - rateMinor) > PENNY }
  }))
  const totals = computed(() => sum(worked.value))

  function body() {
    return {
      party: partyBody(form),
      billToName: form.billToName.trim() || undefined,
      supplierNumber: form.supplierNumber.trim(),
      issueOn: form.issueOn || null,
      dueOn: form.dueOn || null,
      taxNumber: form.taxNumber.trim(),
      internalNote: form.internalNote.trim(),
      lines: form.lines.map(l => ({
        ...lineBody(l),
        ...(choices.value?.registered && l.taxCode ? { taxCode: l.taxCode, ...(l.taxMinor === null ? {} : { taxMinor: l.taxMinor }) } : {}),
        ...(choices.value?.budgetLines?.length ? { budgetLineId: l.budgetLineId ?? null, budgetRequestId: l.budgetRequestId ?? null } : {}),
      })),
    }
  }

  function missing(): { name: string, message: string }[] {
    return [
      ...partyNeeds(form),
      ...lineNeeds(form.lines),
    ]
  }
  return { form, worked, totals, load, addLine, removeLine, body, missing }
}
