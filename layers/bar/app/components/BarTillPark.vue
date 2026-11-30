<!-- Parked sales in the bar panel (BAR-15): "Park" sets the basket aside under a name from
     bar.park-label or the opening's next number, so the next customer can be served; "Parked" lists
     the outlet's parked sales for anyone selling there to recall one, once, to the panel. -->
<script setup lang="ts">
export interface ParkedBasket { outletId: string, clientKey: string, lines: { variantId: string, quantity: number, choices?: { groupId: string, key: string }[], discount?: { amountMinor: number, reasonTermId: string } }[] }
interface Parked { id: string, label: string | null, number: number | null, totalMinor: number, parkedAt: number, basket: ParkedBasket }

const props = defineProps<{ outletId: string, basket: Record<string, unknown> | null, locked: boolean }>()
const emit = defineEmits<{
  /** The basket was parked: the panel starts a new one. */
  parked: []
  /** A parked sale was recalled: the panel takes up its basket. */
  recall: [ParkedBasket]
}>()

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { time } = useDates()
const { toRefusal } = useRefusal()
const toast = useToast()
const { data: labels } = await useAPI<{ terms: { id: string, label: string }[] }>('/api/core/vocabularies/bar.park-label/terms', { key: 'bar:park-labels', default: () => ({ terms: [] }) })

const parking = ref(false)
const listing = ref(false)
const busy = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const sales = ref<Parked[]>([])
const nameOf = (p: Pick<Parked, 'label' | 'number'>) => p.label ?? t('bar.desk.park.number', { number: p.number ?? 0 })

async function load() {
  try {
    sales.value = (await $api<{ sales: Parked[] }>('/api/bar/sales/parked', { query: { outlet: props.outletId } })).sales
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
watch(() => props.outletId, load, { immediate: true })
// A sale finished or cleared here may have been one that was parked, and others park at their own tills.
watch(() => props.basket, (now, before) => {
  if (!now && before) void load()
})
watch(listing, (v) => {
  refusal.value = null
  if (v) void load()
})

async function run(work: () => Promise<void>) {
  busy.value = true
  refusal.value = null
  try {
    await work()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    busy.value = false
  }
}
const park = (label: { termId: string } | { numbered: true }) => run(async () => {
  const made = await $api<{ saleId: string }>('/api/bar/sales/park', { method: 'POST', body: { basket: props.basket, label }, headers: { 'idempotency-key': crypto.randomUUID() } })
  parking.value = false
  emit('parked')
  await load()
  const named = sales.value.find(s => s.id === made.saleId)
  toast.add({ id: 'bar-till', title: t('bar.desk.park.done', { name: named ? nameOf(named) : '' }), color: 'success', icon: 'i-lucide-square-parking' })
})
const recall = (sale: Parked) => run(async () => {
  const back = await $api<{ basket: ParkedBasket }>(`/api/bar/sales/${sale.id}/recall`, { method: 'POST', body: {}, headers: { 'idempotency-key': crypto.randomUUID() } })
  listing.value = false
  emit('recall', back.basket)
  await load()
})
</script>

<template>
  <UButton
    v-if="basket"
    color="neutral"
    variant="ghost"
    icon="i-lucide-square-parking"
    :ui="{ label: 'max-sm:sr-only' }"
    :label="t('bar.desk.park.button')"
    :disabled="locked"
    @click="parking = true"
  />
  <UButton
    v-if="sales.length"
    color="neutral"
    variant="ghost"
    icon="i-lucide-list-restart"
    :ui="{ label: 'max-sm:sr-only' }"
    :label="t('bar.desk.park.list-button', { count: sales.length })"
    :disabled="locked"
    @click="listing = true"
  />
  <UModal
    v-model:open="parking"
    :title="t('bar.desk.park.title')"
    :description="t('bar.desk.park.help')"
  >
    <template #body>
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <div class="flex flex-wrap gap-2">
          <UButton
            v-for="label in labels.terms"
            :key="label.id"
            color="neutral"
            variant="outline"
            :label="label.label"
            :loading="busy"
            @click="park({ termId: label.id })"
          />
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-hash"
            :label="t('bar.desk.park.numbered')"
            :loading="busy"
            @click="park({ numbered: true })"
          />
        </div>
      </div>
    </template>
  </UModal>
  <UModal
    v-model:open="listing"
    :title="t('bar.desk.park.list-title')"
    :description="basket ? t('bar.desk.park.busy') : undefined"
  >
    <template #body>
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <EmptyState
          v-if="!sales.length"
          icon="i-lucide-square-parking"
          :title="t('bar.desk.park.empty')"
        />
        <ul
          v-else
          class="divide-y divide-default"
        >
          <li
            v-for="sale in sales"
            :key="sale.id"
            class="flex items-center justify-between gap-3 py-2"
          >
            <div class="min-w-0">
              <p class="truncate font-medium">
                {{ nameOf(sale) }}
              </p>
              <p class="text-sm text-muted">
                {{ t('bar.desk.park.summary', { total: money(sale.totalMinor), time: time(sale.parkedAt) }) }}
              </p>
            </div>
            <UButton
              color="neutral"
              variant="outline"
              :label="t('bar.desk.park.recall')"
              :loading="busy"
              :disabled="!!basket"
              @click="recall(sale)"
            />
          </li>
        </ul>
      </div>
    </template>
  </UModal>
</template>
