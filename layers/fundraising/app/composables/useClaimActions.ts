// The claim screen's one-press steps: refresh, make ready, reopen and cancel (cancel asks first). A
// refusal is shown above the claim; success toasts and reloads it.
export function useClaimActions(claimId: Ref<string>, done: () => unknown) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { confirm } = useConfirm()
  const toast = useToast()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const busy = ref<string | null>(null)

  async function run(step: 'refresh' | 'ready' | 'reopen' | 'cancel') {
    if (step === 'cancel' && !await confirm({ verb: t('fundraising.claim.cancel'), thing: t('fundraising.claim.this'), consequence: t('fundraising.claim.cancel-consequence'), button: t('fundraising.claim.cancel') })) return
    refusal.value = null
    busy.value = step
    try {
      await $api(`/api/fundraising/claims/${claimId.value}/step`, { method: 'POST', body: { step }, headers: { 'idempotency-key': crypto.randomUUID() } })
      toast.add({ title: t(`fundraising.claim.done.${step}`), color: 'success' })
      await done()
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
    finally {
      busy.value = null
    }
  }

  return { refusal, busy, run }
}
