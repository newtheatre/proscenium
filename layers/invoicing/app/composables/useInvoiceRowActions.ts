// S1's row menu (right-click or the row's button): Open, Send again, Record a payment, Make a credit
// note and Copy number. A payment or credit note opens the invoice with its dialog up.
import type { DropdownMenuItem } from '@nuxt/ui'

export interface InvoiceListRow {
  id: string
  number: string | null
  billToName: string
  canSend: boolean
  canPay: boolean
  canCredit: boolean
}

export function useInvoiceRowActions(reload: () => Promise<void>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const at = (row: InvoiceListRow, then?: 'payment' | 'credit') => `/console/invoicing/invoices/${row.id}${then ? `?then=${then}` : ''}`

  async function send(row: InvoiceListRow) {
    try {
      const done = await $api<{ step: string }>(`/api/invoicing/invoices/${row.id}/send`, { method: 'POST' })
      toast.add({ title: t(done.step === 'sent' ? 'invoicing.screens.list.sent' : 'invoicing.screens.list.reminded', { number: row.number ?? '' }), color: 'success' })
      await reload()
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
    }
  }
  async function copy(row: InvoiceListRow) {
    await navigator.clipboard.writeText(row.number ?? '')
    toast.add({ title: t('invoicing.screens.list.copied', { number: row.number ?? '' }), color: 'success' })
  }

  return (row: InvoiceListRow): DropdownMenuItem[] => [
    { label: t('invoicing.screens.list.open'), icon: 'i-lucide-arrow-right', to: at(row) },
    ...(row.canSend ? [{ label: t('invoicing.screens.send.remind'), icon: 'i-lucide-mail', onSelect: () => { void send(row) } }] : []),
    ...(row.canPay ? [{ label: t('invoicing.screens.payment.title'), icon: 'i-lucide-banknote', to: at(row, 'payment') }] : []),
    ...(row.canCredit ? [{ label: t('invoicing.screens.credit.title'), icon: 'i-lucide-receipt', to: at(row, 'credit') }] : []),
    ...(row.number ? [{ label: t('invoicing.screens.list.copy'), icon: 'i-lucide-copy', onSelect: () => { void copy(row) } }] : []),
  ]
}
