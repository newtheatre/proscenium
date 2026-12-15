// Copy payment link (IE-11a). Only the link's hash is kept, so the server answers the link itself; it
// goes on the clipboard, or, where the browser will not lend it, into the toast to copy by hand.
import type { MaybeRefOrGetter } from 'vue'

export function useInvoicePaymentLink(id: MaybeRefOrGetter<string>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const toast = useToast()
  const { toRefusal } = useRefusal()

  async function copy(): Promise<void> {
    let url: string
    try {
      url = (await $api<{ url: string }>(`/api/invoicing/invoices/${toValue(id)}/link`, { method: 'POST', body: {} })).url
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.add({ title: t('invoicing.screens.link.copied'), description: t('invoicing.screens.link.copied-help'), color: 'success' })
    }
    catch {
      toast.add({ title: t('invoicing.screens.link.not-copied'), description: url, color: 'warning' })
    }
  }
  return { copy }
}
