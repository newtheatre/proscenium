// The lines an invoice or a bill editor holds, kept in one place so both work out a line's net, rate
// and totals the same way as the server (the shared arithmetic in shared/invoices).
import { lineNet } from '../../shared/invoices'

export interface DraftChoices {
  accounts: { id: string, code: string, name: string }[]
  registered: boolean
  taxCodes: { code: string, label: string, rateBp: number }[]
  defaultTaxCode: string
  taxNumberSet: boolean
  /** Whether Companies is on, so a company may be the party. */
  companies?: boolean
}
export interface LineForm { key: string, description: string, quantity: number, unitMinor: number | null, accountId: string | undefined, taxCode: string | undefined }
export interface SavedLineBase { description: string, quantityMilli: number, unitMinor: number, accountId: string | null, taxCode: string }

const MILLI = 1000 // not-policy: quantities are held in thousandths

export function useDraftLines(choices: Ref<Pick<DraftChoices, 'accounts' | 'registered' | 'taxCodes' | 'defaultTaxCode'> | null | undefined>) {
  const blank = (): LineForm => ({
    key: crypto.randomUUID(),
    description: '',
    quantity: 1,
    unitMinor: null,
    accountId: choices.value?.accounts.length === 1 ? choices.value.accounts[0]!.id : undefined,
    taxCode: choices.value?.registered ? choices.value.defaultTaxCode : undefined,
  })
  const fromSaved = (l: SavedLineBase): LineForm => ({
    key: crypto.randomUUID(),
    description: l.description,
    quantity: l.quantityMilli / MILLI,
    unitMinor: l.unitMinor,
    accountId: l.accountId ?? undefined,
    taxCode: choices.value?.registered ? l.taxCode : undefined,
  })
  const rateOf = (code: string | undefined) => choices.value?.taxCodes.find(c => c.code === code)?.rateBp ?? 0
  const netOf = (l: LineForm) => lineNet(Math.round(l.quantity * MILLI), l.unitMinor ?? 0)
  const sum = (worked: { netMinor: number, taxMinor: number }[]) => {
    const netMinor = worked.reduce((n, l) => n + l.netMinor, 0)
    const taxMinor = worked.reduce((n, l) => n + l.taxMinor, 0)
    return { netMinor, taxMinor, totalMinor: netMinor + taxMinor }
  }
  const lineBody = (l: LineForm) => ({ description: l.description.trim(), quantityMilli: Math.round(l.quantity * MILLI), unitMinor: l.unitMinor ?? 0, accountId: l.accountId ?? '' })
  /** Each empty required box on the lines, named as UForm names its field. */
  const lineNeeds = (lines: LineForm[]) => lines.flatMap((l, i) => needs({ [`lines.${i}.description`]: l.description.trim(), [`lines.${i}.unitMinor`]: l.unitMinor, [`lines.${i}.accountId`]: l.accountId }))
  return { blank, fromSaved, rateOf, netOf, sum, lineBody, lineNeeds }
}

/** Adding, removing and restoring an editor's lines; an editor always shows at least one. */
export function useLineList<L extends LineForm>(form: { lines: L[] }, make: () => L) {
  return {
    addLine: () => { form.lines.push(make()) },
    removeLine: (key: string) => { form.lines = form.lines.filter(l => l.key !== key) },
    restore: <S>(saved: S[], map: (l: S) => L): L[] => saved.length ? saved.map(map) : [make()],
  }
}

/** An editor's save, refusal and the figures beside its lines, shared by the invoice and bill editors. */
export function useDraftEditor<B>(props: { choices: Pick<DraftChoices, 'accounts' | 'registered' | 'taxCodes'>, currency: string, submit: (body: B) => Promise<void> }, totals: Ref<{ netMinor: number, taxMinor: number, totalMinor: number }>, body: () => B, formEl: ReturnType<typeof useFormRef>) {
  const { t } = useT()
  const { toRefusal, fieldErrors } = useRefusal()
  const text = useInvoiceText()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  async function save() {
    refusal.value = null
    try {
      await props.submit(body())
    }
    catch (e) {
      refusal.value = toRefusal(e)
      formEl.value?.setErrors(fieldErrors(refusal.value))
    }
  }
  const accountItems = computed(() => props.choices.accounts.map(a => ({ value: a.id, label: a.name, description: a.code })))
  const taxItems = computed(() => props.choices.taxCodes.map(c => ({ value: c.code, label: c.label })))
  const money = (minor: number) => text.money(minor, props.currency)
  const total = (minor: number) => ({ label: t('invoicing.screens.invoices.total'), value: money(minor) })
  const facts = computed(() => props.choices.registered
    ? [
        { label: t('invoicing.screens.invoices.net'), value: money(totals.value.netMinor) },
        { label: t('invoicing.screens.invoices.vat'), value: money(totals.value.taxMinor) },
        total(totals.value.totalMinor),
      ]
    : [total(totals.value.totalMinor)])
  return { t, refusal, save, accountItems, taxItems, money, facts }
}
