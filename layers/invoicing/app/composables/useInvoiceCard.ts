// Paying an invoice by card from its public page (IE-12), sending the owed figure shown (decision 0004);
// then Payments' card form or the provider's page, the server's answer and the invoice afresh.
interface CardStep { kind: 'client-secret', provider: string, secret: string, publishableKey: string }

export function useInvoiceCard(token: Ref<string>, owedMinor: Ref<number>, refresh: () => Promise<void>) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const card = ref<CardStep | null>(null)
  const intentId = ref('')
  const starting = ref(false)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const returnUrl = computed(() => import.meta.client ? `${window.location.origin}/invoice/${token.value}` : '')

  async function start() {
    refusal.value = null
    starting.value = true
    try {
      const started = await $api<{ intentId: string, next: { kind: string, url?: string } }>(`/api/invoicing/pay/${token.value}/card` as string, { method: 'POST', body: { expectedOwedMinor: owedMinor.value }, headers: { 'idempotency-key': crypto.randomUUID() } })
      intentId.value = started.intentId
      if (started.next.kind === 'client-secret') card.value = started.next as unknown as CardStep
      else if ((started.next.kind === 'redirect' || started.next.kind === 'handoff') && started.next.url) await navigateTo(started.next.url, { external: true })
      else await submitted()
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
    finally {
      starting.value = false
    }
  }

  async function submitted() {
    if (intentId.value) await $api(`/api/invoicing/pay/${token.value}/check` as string, { method: 'POST', body: { intentId: intentId.value } }).catch(() => null)
    card.value = null
    await refresh()
  }

  return { card, starting, refusal, returnUrl, start, submitted, cancel: () => { card.value = null } }
}
