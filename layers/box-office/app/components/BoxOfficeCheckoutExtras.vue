<!-- What other modules offer beside the tickets at Check and pay (payments.checkout-extra), such as a
     gift: a card for each, headed by its label, with its own component inside. The buyer's choices go
     up as the extras to send with checkout, and what they add as lines for the basket's total. -->
<script setup lang="ts">
import type { Component } from 'vue'

export interface ExtraInput { extra: string, input: unknown }
export interface ExtrasAdded { lines: { extra: string, label: string, amountMinor: number }[], amountMinor: number }
interface Offer { extra: string, label: string, panel: string }

const props = defineProps<{ orderId: string, token: string, amountMinor: number, locked: boolean }>()
const chosen = defineModel<ExtraInput[]>({ default: () => [] })
const emit = defineEmits<{ added: [ExtrasAdded] }>()

const { $api, vueApp } = useNuxtApp()
const headers = computed(() => ({ 'x-basket-token': props.token }))
const offers = ref<{ offer: Offer, component: Component }[]>([])
const inputs = reactive<Record<string, unknown>>({})
const none: ExtrasAdded = { lines: [], amountMinor: 0 }

onMounted(async () => {
  const found = await $api<{ offers: Offer[] }>(`/api/box-office/baskets/${encodeURIComponent(props.orderId)}/extras`, { headers: headers.value }).catch(() => ({ offers: [] }))
  // An extra whose component no layer supplies is left out rather than breaking checkout.
  offers.value = found.offers.flatMap((offer) => {
    const component = vueApp.component(offer.panel)
    return component ? [{ offer, component }] : []
  })
})

// Each change asks what the choice adds, so the total shown is the one checkout expects.
let asked = 0
watch(inputs, async () => {
  const extras = Object.entries(inputs).filter(([, input]) => input !== null && input !== undefined).map(([extra, input]) => ({ extra, input }))
  chosen.value = extras
  const mine = ++asked
  const added = extras.length
    ? await $api<ExtrasAdded>(`/api/box-office/baskets/${encodeURIComponent(props.orderId)}/extras/summary`, { method: 'POST', body: { extras }, headers: headers.value }).catch(() => none)
    : none
  if (mine === asked) emit('added', added)
}, { deep: true })
// Checkout cleared the choice after a refusal: each card starts again.
watch(chosen, (now) => {
  if (now.length) return
  for (const key of Object.keys(inputs)) inputs[key] = null
})
</script>

<template>
  <section
    v-for="{ offer, component } in offers"
    :key="offer.extra"
    class="space-y-3 rounded-lg border border-default p-4"
    :aria-labelledby="`extra-${offer.extra}`"
  >
    <h3
      :id="`extra-${offer.extra}`"
      class="font-semibold"
    >
      {{ offer.label }}
    </h3>
    <component
      :is="component"
      v-model="inputs[offer.extra]"
      :amount-minor="amountMinor"
      :locked="locked"
    />
  </section>
</template>
