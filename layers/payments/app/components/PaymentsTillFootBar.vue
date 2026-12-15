<!-- Where there is no room beside the panels: a bar at the foot, in reach of a thumb, says what was last
     added, with an undo, and takes payment; the receipt opens from it as a sheet. -->
<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import { methodIcon } from '../../shared/till'
import { injectPaymentsTill } from '../composables/usePaymentsTill'

const { t } = useT()
const { basket, split, sale: s, payment: p, money: m, sheet, clearAll } = injectPaymentsTill()
const { money } = m
const { groups, count, added, undoAdded, total } = basket
const { splitting } = split
const { sale, finished, due, nextCustomer, taking, takePayment } = s
const { methods, methodLabel, payable, payWith } = p
// A scrolling box takes a swipe as a scroll, so the sheet's body only scrolls when the sale is too long to fit.
const sheetBody = ref<HTMLElement | null>(null)
const sheetScrolls = ref(false)
useResizeObserver(() => [sheetBody.value, sheetBody.value?.parentElement], () => {
  const body = sheetBody.value?.parentElement
  sheetScrolls.value = !!body && body.scrollHeight > body.clientHeight + 1
})
</script>

<template>
  <div
    v-if="groups.length || sale || finished"
    class="sticky bottom-2 z-10 mt-6 space-y-2 rounded-xl border border-default bg-elevated p-3 shadow-lg"
    :aria-label="t('payments.screens.till.total-label')"
    role="region"
  >
    <p
      v-if="added && !sale"
      class="flex min-w-0 items-center gap-1 text-sm"
      role="status"
    >
      <span class="truncate">{{ t('payments.screens.till.added', { name: added.label }) }}</span>
      <UButton
        size="sm"
        variant="link"
        class="shrink-0"
        :label="t('payments.screens.till.undo')"
        @click="undoAdded"
      />
    </p>
    <div class="flex items-stretch gap-2">
      <UButton
        color="neutral"
        variant="soft"
        size="xl"
        class="shrink-0"
        trailing-icon="i-lucide-chevron-up"
        :label="t('payments.screens.till.sale', { count })"
        @click="sheet = true"
      />
      <UButton
        v-if="sale"
        block
        size="xl"
        class="min-w-0 justify-center"
        :label="t('payments.screens.till.due', { amount: money(due) })"
        @click="sheet = true"
      />
      <UButton
        v-else-if="finished && !groups.length"
        block
        size="xl"
        class="min-w-0 justify-center"
        icon="i-lucide-user-round-plus"
        :label="t('payments.screens.till.next-customer')"
        @click="nextCustomer"
      />
      <UButton
        v-else-if="methods.length"
        block
        size="xl"
        class="min-w-0 justify-center"
        :icon="methodIcon(methods[0]!)"
        :loading="taking"
        :disabled="!payable"
        :label="t('payments.screens.till.pay-by', { method: methodLabel(methods[0]!), amount: money(total) })"
        @click="payWith(methods[0]!)"
      />
      <UButton
        v-else
        block
        size="xl"
        class="min-w-0 justify-center"
        icon="i-lucide-banknote"
        :loading="taking"
        :disabled="!payable"
        :label="t('payments.screens.till.take', { amount: money(total) })"
        @click="takePayment"
      />
    </div>
  </div>
  <UDrawer
    v-model:open="sheet"
    :title="t('payments.screens.till.sale', { count })"
    :description="t('payments.screens.till.sale-help')"
    :ui="{ body: sheetScrolls ? undefined : 'overflow-y-visible' }"
  >
    <template #body>
      <div ref="sheetBody">
        <div
          v-if="groups.length && !sale && !splitting"
          class="-mt-2 flex justify-end"
        >
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-trash-2"
            :label="t('payments.screens.till.clear')"
            @click="clearAll"
          />
        </div>
        <PaymentsTillReceipt />
      </div>
    </template>
  </UDrawer>
</template>
