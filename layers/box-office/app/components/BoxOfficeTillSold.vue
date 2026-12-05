<!-- What a till sale made (till proposal): each booking with its reference, tickets and passes, so the
     seller can admit the buyer, print or open it, until the till moves on to the next customer. -->
<script setup lang="ts">
import type { TillSoldOrder } from '../composables/useTillSold'
import type { TillRefusal } from '../composables/useTillPasses'

/** `oneSection`: whether a performance sells in one section, which is then not named. */
defineProps<{ orders: TillSoldOrder[], busy: string | null, refusal: TillRefusal | null, oneSection: (performanceId: string | undefined) => boolean }>()
const emit = defineEmits<{ admit: [TillSoldOrder] }>()

const { t } = useT()
const { money } = await useMoney()
const { dateTime } = useDates()
const waitingIn = (o: TillSoldOrder) => o.lines.filter(l => !l.admitted).length
</script>

<template>
  <div class="space-y-4">
    <RefusalNotice :refusal="refusal" />
    <div
      v-for="o in orders"
      :key="o.orderId"
      class="space-y-3 rounded-lg border border-default p-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-lg font-semibold">
          {{ t('box-office.screens.panel.order', { reference: o.reference }) }}
        </h3>
        <StatusBadge
          tone="success"
          :label="t('box-office.screens.panel.states.confirmed')"
        />
      </div>
      <p
        v-if="o.performance"
        class="text-sm text-muted"
      >
        {{ o.performance.title }}, {{ dateTime(o.performance.startsAt) }}
      </p>
      <ul
        class="divide-y divide-default"
        :aria-label="t('box-office.screens.panel.sold.tickets')"
      >
        <li
          v-for="line in o.lines"
          :key="line.id"
          class="flex items-center justify-between gap-2 py-1.5"
        >
          <span>{{ line.band && !oneSection(o.performance?.id) ? t('box-office.screens.panel.sold.line', { band: line.band, type: line.ticketType }) : line.ticketType }}</span>
          <span class="flex shrink-0 items-center gap-2">
            <UBadge
              v-if="line.admitted"
              color="success"
              variant="subtle"
              :label="t('box-office.screens.panel.admitted')"
            />
            <span class="tabular-nums">{{ money(line.amountMinor) }}</span>
          </span>
        </li>
      </ul>
      <ul
        v-if="o.passes.length"
        class="space-y-1 text-sm"
        :aria-label="t('box-office.screens.panel.pass.sold')"
      >
        <li
          v-for="p in o.passes"
          :key="p.code ?? p.name"
          class="flex flex-wrap items-center gap-x-2"
        >
          <UIcon
            name="i-lucide-id-card"
            class="size-4 text-muted"
          />
          <span>{{ t('box-office.screens.panel.pass.sold-line', { name: p.name, price: p.priceName, holder: p.holder ?? t('box-office.screens.panel.pass.no-holder') }) }}</span>
          <span
            v-if="p.code"
            class="font-mono"
          >{{ p.code }}</span>
        </li>
      </ul>
      <!-- Tickets not yet in: the booking's code for the door, to photograph, for a buyer with no email. -->
      <div
        v-if="waitingIn(o) && o.performance"
        class="flex flex-col items-center gap-1 text-center"
      >
        <QrCode
          :value="o.reference"
          :label="t('box-office.screens.panel.sold.qr', { reference: o.reference })"
        />
        <p class="text-sm text-muted">
          {{ t('box-office.screens.panel.sold.qr-help') }}
        </p>
      </div>
      <p
        v-if="o.buyer"
        class="flex items-center gap-2 text-sm"
      >
        <UIcon
          name="i-lucide-mail-check"
          class="size-4 text-success"
        />{{ t('box-office.screens.panel.sold.emailed', { name: o.buyer }) }}
      </p>
      <div class="flex flex-wrap gap-2">
        <UButton
          v-if="waitingIn(o) && o.performance"
          icon="i-lucide-door-open"
          color="neutral"
          variant="outline"
          :label="t('box-office.screens.panel.sold.admit', { count: waitingIn(o) })"
          :loading="busy === o.orderId"
          @click="emit('admit', o)"
        />
        <UButton
          :to="`/console/box-office/orders/${o.orderId}/print`"
          target="_blank"
          icon="i-lucide-printer"
          color="neutral"
          variant="outline"
          :label="t('box-office.screens.panel.sold.print')"
        />
        <UButton
          :to="`/console/box-office/orders/${o.orderId}`"
          icon="i-lucide-external-link"
          color="neutral"
          variant="ghost"
          :label="t('box-office.screens.panel.sold.open')"
        />
      </div>
    </div>
  </div>
</template>
