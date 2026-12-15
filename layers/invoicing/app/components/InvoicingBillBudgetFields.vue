<!-- A bill line's budget line (IE-24), offered while Budgets is on, with the approved spending request
     it fulfils if any. Going over the line warns here and never blocks the bill. -->
<script setup lang="ts">
import type { BudgetLineChoice } from '../composables/useBillDraft'

const props = defineProps<{ index: number, budgetLines: BudgetLineChoice[], netMinor: number, currency: string }>()
const lineId = defineModel<string | undefined>('lineId', { required: true })
const requestId = defineModel<string | undefined>('requestId', { required: true })
const { t } = useT()
const { money } = useMoneyText()
const lineItems = computed(() => props.budgetLines.map(l => ({ value: l.id, label: l.name, description: l.budgetName })))
const chosen = computed(() => props.budgetLines.find(l => l.id === lineId.value))
const requestItems = computed(() => (chosen.value?.requests ?? []).map(r => ({ value: r.id, label: r.description, description: money(r.remainingMinor, props.currency) })))
watch(lineId, () => { if (!chosen.value?.requests.some(r => r.id === requestId.value)) requestId.value = undefined })
/** What this line adds beyond what its request already holds, against what is left on the budget line. */
const overBy = computed(() => {
  if (!chosen.value) return 0
  const held = chosen.value.requests.find(r => r.id === requestId.value)?.remainingMinor ?? 0
  return Math.max(0, props.netMinor - Math.min(props.netMinor, held) - chosen.value.remainingMinor)
})
</script>

<template>
  <UFormField
    :name="`lines.${index}.budgetLineId`"
    :label="t('invoicing.screens.bill.budget-line')"
    :help="t('invoicing.screens.bill.budget-line-help')"
  >
    <USelectMenu
      v-model="lineId"
      :items="lineItems"
      value-key="value"
      clear
    />
  </UFormField>
  <UFormField
    v-if="requestItems.length"
    :name="`lines.${index}.budgetRequestId`"
    :label="t('invoicing.screens.bill.budget-request')"
    :help="t('invoicing.screens.bill.budget-request-help')"
    class="sm:col-span-2"
  >
    <USelectMenu
      v-model="requestId"
      :items="requestItems"
      value-key="value"
      clear
    />
  </UFormField>
  <UAlert
    v-if="overBy && chosen"
    class="sm:col-span-3"
    color="warning"
    variant="subtle"
    icon="i-lucide-triangle-alert"
    :description="t('invoicing.screens.bill.over-budget', { amount: money(overBy, currency), line: chosen.name })"
  />
</template>
