<!-- A booking found at the till (R-3, R-4, R-5): what it means for the money, said large enough to read
     across a counter, then its tickets to change, split or add to while it is reserved. -->
<script setup lang="ts">
import { injectTillFound, type TillOrderLine } from '../composables/useTillFound'

/** `inSale`: the booking is in the till's sale, whose receipt then has the Clear. */
defineProps<{ locked: boolean, admit: boolean, inSale: boolean, canUpgrade: boolean }>()
const emit = defineEmits<{ upgrade: [] }>()

const { t } = useT()
const { money } = await useMoney()
const { order, busy, about, find, reinstate, confirmFree, cancelPending, compLine, addChoices, adding, addTicket, splitting, picked, rest, stopSplitting, split, clear } = injectTillFound()

// A ticket already paid for, or a comp, must never look like something to charge for (Matt, 19 November).
const ICONS = { comp: 'i-lucide-gift', pass: 'i-lucide-id-card', paid: 'i-lucide-circle-check-big' }
const kindOf = (lines: TillOrderLine[]) => (['comp', 'pass'] as const).find(k => lines.length && lines.every(l => l.free === k)) ?? 'paid'
const verdict = computed(() => {
  const o = order.value
  if (!o || o.released) return null
  if (o.state === 'cancelled') return { color: 'error' as const, icon: 'i-lucide-ban', title: t('box-office.screens.panel.verdict.cancelled'), description: t('box-office.screens.panel.verdict.cancelled-help') }
  if (o.state !== 'confirmed') return null
  const scanned = o.lines.find(l => l.id === o.scannedLineId)
  const kind = kindOf(scanned ? [scanned] : o.lines)
  const description = scanned?.admittedAt ? t('box-office.screens.panel.verdict.in-already') : t('box-office.screens.panel.verdict.nothing-to-take')
  return { color: kind === 'paid' ? 'success' as const : 'info' as const, icon: ICONS[kind], title: t(`box-office.screens.panel.verdict.${kind}`), description }
})
// A ticket scanned is felt as well as seen, on a phone that can.
watch(verdict, (v) => {
  if (v && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(v.color === 'success' || v.color === 'info' ? 80 : [60, 60, 60]) // not-policy: a short buzz, or three for something to do
})
</script>

<template>
  <div
    v-if="order"
    class="space-y-3 rounded-lg border border-default p-4"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="font-medium">
        {{ t('box-office.screens.panel.order', { reference: order.reference }) }}
      </h3>
      <StatusBadge v-bind="tillStateBadge(order.state, t)" />
    </div>
    <p
      v-if="about(order)"
      class="text-sm text-muted"
    >
      {{ about(order) }}
    </p>
    <UAlert
      v-if="verdict"
      :color="verdict.color"
      variant="solid"
      :icon="verdict.icon"
      :title="verdict.title"
      :description="verdict.description"
      role="status"
      :ui="{ title: 'text-xl font-bold sm:text-2xl', description: 'text-base', icon: 'size-8' }"
    />
    <ul class="space-y-2">
      <BoxOfficeTillFoundLine
        v-for="(line, i) in order.lines"
        :key="line.id"
        :line="line"
        :n="i + 1"
        :locked="locked"
      />
    </ul>
    <UAlert
      v-if="order.released"
      color="warning"
      variant="subtle"
      icon="i-lucide-clock-alert"
      :title="t('box-office.screens.panel.released.title')"
      :description="t('box-office.screens.panel.released.description')"
      :actions="locked ? [] : [{ label: t('box-office.screens.panel.released.seat'), color: 'primary', loading: busy, onClick: () => { void reinstate() } }]"
    />
    <UAlert
      v-if="order.state === 'awaiting_payment' && order.intentId && !locked"
      color="warning"
      variant="subtle"
      icon="i-lucide-hourglass"
      :title="t('box-office.screens.panel.pending.title')"
      :description="t('box-office.screens.panel.pending.description')"
      :actions="[{ label: t('box-office.screens.panel.pending.cancel'), color: 'neutral', variant: 'outline', loading: busy, onClick: () => { void cancelPending() } }]"
    />
    <UForm
      v-if="order.state === 'reserved' && addChoices.length"
      :state="{ adding }"
      :validate="() => needs({ adding })"
      novalidate
      @submit="addTicket"
    >
      <!-- The button sits on the select's own row, so an error line under it cannot push it out of line. -->
      <UFormField
        name="adding"
        :label="t('box-office.screens.panel.add')"
      >
        <div class="flex gap-2">
          <USelect
            v-model="adding"
            class="min-w-0 flex-1"
            :items="addChoices"
            :placeholder="t('box-office.screens.panel.add-placeholder')"
            :disabled="locked || busy"
          />
          <UButton
            type="submit"
            :label="t('box-office.screens.panel.add-button')"
            color="neutral"
            variant="outline"
            :disabled="locked || busy"
          />
        </div>
      </UFormField>
    </UForm>
    <div
      v-if="order.state === 'reserved' && order.lines.length > 1"
      class="flex flex-wrap gap-2"
    >
      <UButton
        v-if="!splitting"
        icon="i-lucide-split"
        color="neutral"
        variant="outline"
        :label="t('box-office.screens.panel.split')"
        :disabled="locked || busy"
        @click="splitting = true"
      />
      <template v-else>
        <UButton
          :label="t('box-office.screens.panel.split-confirm', { count: picked.length })"
          :disabled="locked || busy || !picked.length || picked.length === order.lines.length"
          :loading="busy"
          @click="split"
        />
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('core.form.cancel')"
          @click="stopSplitting"
        />
      </template>
    </div>
    <p
      v-if="splitting"
      class="text-sm text-muted"
    >
      {{ t('box-office.screens.panel.split-help') }}
    </p>
    <UAlert
      v-if="rest"
      color="info"
      variant="subtle"
      icon="i-lucide-split"
      :description="t('box-office.screens.panel.split-rest', { reference: rest.reference, amount: money(rest.amountMinor, rest.currency) })"
    />
    <p
      v-if="!order.released"
      class="font-medium"
    >
      {{ order.amountDueMinor > 0 ? t('box-office.screens.panel.due', { amount: money(order.amountDueMinor, order.currency) }) : t('box-office.screens.panel.nothing-due') }}
    </p>
    <UButton
      v-if="order.state === 'reserved' && !order.released && order.totalMinor === 0"
      icon="i-lucide-check"
      size="xl"
      block
      :label="t(admit ? 'box-office.screens.panel.confirm-free-admit' : 'box-office.screens.panel.confirm-free')"
      :loading="busy"
      :disabled="locked"
      @click="confirmFree"
    />
    <BoxOfficeTillComp
      :line="compLine"
      :order-id="order.orderId"
      @close="compLine = null"
      @done="compLine = null; find(order.reference)"
    />
    <UButton
      v-if="canUpgrade"
      icon="i-lucide-id-card"
      color="neutral"
      variant="outline"
      class="w-full justify-center sm:w-auto"
      :label="t('box-office.screens.panel.upgrade')"
      :disabled="locked || busy"
      @click="emit('upgrade')"
    />
    <!-- While the booking is in the sale, the receipt's Clear puts it away; one Clear at a time. -->
    <UButton
      v-if="!inSale"
      :label="t('box-office.screens.panel.clear')"
      color="neutral"
      variant="link"
      :disabled="locked"
      @click="clear"
    />
  </div>
</template>
