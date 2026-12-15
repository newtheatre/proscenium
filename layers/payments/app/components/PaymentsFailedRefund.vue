<!-- A refund the provider turned down (ruling 4), on Needs attention: tried again through the provider,
     or recorded as paid another way, posted from that method's account. Either replaces it once. -->
<script setup lang="ts">
interface FailedRefund { id: string, amountMinor: number, currency: string, method: string, sinceMs: number, mayAct?: boolean }

const props = defineProps<{ refund: FailedRefund }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { money, waited } = await useMoney()
const { confirm } = useConfirm()
const { toRefusal } = useRefusal()
const toast = useToast()

const METHODS = ['bank-transfer', 'cheque', 'petty-cash', 'parent-body'] as const
const paidBy = ref<typeof METHODS[number]>('bank-transfer')
const methods = computed(() => METHODS.map(value => ({ value, label: t(`payments.screens.attention.paid-by.${value}`) })))
// The button pressed spins; both wait until it is done.
const busy = ref<'retry' | 'paid-otherwise' | null>(null)
const amount = computed(() => money(props.refund.amountMinor, props.refund.currency))

async function act(kind: 'retry' | 'paid-otherwise') {
  const ok = await confirm({
    verb: t(`payments.screens.attention.${kind}-verb`),
    thing: t('payments.screens.attention.failed-thing', { amount: amount.value }),
    consequence: t(`payments.screens.attention.${kind}-consequence`, { method: t(`payments.screens.attention.paid-by.${paidBy.value}`) }),
    button: t(`payments.screens.attention.${kind}-button`),
  })
  if (!ok) return
  busy.value = kind
  try {
    await $api(`/api/payments/refunds/${props.refund.id}/${kind}` as string, { method: 'POST', body: kind === 'retry' ? {} : { method: paidBy.value } })
    toast.add({ title: t(`payments.screens.attention.${kind}-done`), color: 'success' })
    emit('changed')
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
</script>

<template>
  <RecordListItem
    :name="`${amount} · ${t(`payments.screens.methods.${refund.method}`)}`"
    :description="t('payments.screens.attention.since', { time: waited(refund.sinceMs) })"
  >
    <div
      v-if="refund.mayAct"
      class="flex flex-wrap items-center gap-2"
    >
      <UButton
        :label="t('payments.screens.attention.retry-button')"
        color="neutral"
        variant="outline"
        size="sm"
        :loading="busy === 'retry'"
        :disabled="busy !== null"
        @click="act('retry')"
      />
      <USelect
        v-model="paidBy"
        :items="methods"
        :aria-label="t('payments.screens.attention.paid-by-label')"
        size="sm"
        class="w-48"
      />
      <UButton
        :label="t('payments.screens.attention.paid-otherwise-button')"
        color="neutral"
        variant="outline"
        size="sm"
        :loading="busy === 'paid-otherwise'"
        :disabled="busy !== null"
        @click="act('paid-otherwise')"
      />
    </div>
  </RecordListItem>
</template>
