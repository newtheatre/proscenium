<!-- A claim's decision log: who did what and when, with any note the claimant was sent. -->
<script setup lang="ts">
import type { ClaimEvent } from '../composables/useClaim'

const props = defineProps<{ events: ClaimEvent[], currency: string }>()
const { t } = useT()
const { dateTime } = useDates()
const text = useBudgetText()
const items = computed(() => props.events.map(e => ({
  date: dateTime(e.at),
  title: t(`budgets.screens.claim-actions.${e.outside ? 'paid-outside' : e.action}`),
  description: [e.byName, e.amountMinor ? text.money(e.amountMinor, props.currency) : null, e.note].filter(Boolean).join(' · '),
  icon: 'i-lucide-dot',
})))
</script>

<template>
  <UTimeline
    :items="items"
    size="xs"
    :ui="{ date: 'text-muted' }"
  />
</template>
