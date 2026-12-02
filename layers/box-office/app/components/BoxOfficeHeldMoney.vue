<!-- Ticket money still held for a cancelled performance (after-sale review L2): refund everyone still
     booked, or keep it as ticket income, offered only to someone who may close a finance period. The
     figure shown is sent back, so a change in between refuses. -->
<script setup lang="ts">
interface Held { heldMinor: number, currency: string, bookings: number, cancelled: boolean, mayKeep: boolean }

const props = defineProps<{ performanceId: string }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()
const { money } = await useMoney()

const base = computed(() => `/api/box-office/performances/${encodeURIComponent(props.performanceId)}/held`)
const { data, refresh } = await useAPI<Held>(() => base.value, { key: `box-office:held:${props.performanceId}` })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const amount = computed(() => data.value ? money(data.value.heldMinor, data.value.currency) : '')

async function settle(what: 'refund' | 'keep') {
  const held = data.value
  if (!held) return
  const asked = await confirm({
    verb: t(`box-office.held.${what}.verb`),
    thing: t('box-office.held.thing', { amount: amount.value }),
    consequence: what === 'refund' ? t('box-office.held.refund.consequence', { count: held.bookings }) : t('box-office.held.keep.consequence'),
    button: t(`box-office.held.${what}.button`),
  })
  if (!asked) return
  refusal.value = null
  try {
    await $api(base.value, { method: 'POST', body: { action: what, expectedMinor: held.heldMinor }, headers: { 'idempotency-key': crypto.randomUUID() } })
    toast.add({ title: t(`box-office.held.${what}.done`, { amount: amount.value }) })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <div
    v-if="data?.cancelled && data.heldMinor > 0"
    class="space-y-3"
  >
    <UAlert
      color="warning"
      variant="subtle"
      icon="i-lucide-banknote"
      :title="t('box-office.held.title', { amount })"
      :description="data.bookings ? t('box-office.held.description', { count: data.bookings }) : t('box-office.held.description-none')"
      :actions="[
        ...(data.bookings ? [{ label: t('box-office.held.refund.button'), color: 'neutral' as const, variant: 'outline' as const, onClick: () => settle('refund') }] : []),
        ...(data.mayKeep ? [{ label: t('box-office.held.keep.button'), color: 'neutral' as const, variant: 'outline' as const, onClick: () => settle('keep') }] : []),
      ]"
    />
    <RefusalNotice :refusal="refusal" />
  </div>
</template>
