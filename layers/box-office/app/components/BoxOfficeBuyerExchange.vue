<!-- Swapping tickets to another performance of the same show from the booking's page (BO-55), on the
     theatre's terms. The buyer chooses the performance and tickets, sees what it costs or gives back,
     then swaps; a dearer swap is paid for online here, with Payments' card form. -->
<script setup lang="ts">
import type { BookingView } from '../utils/booking'

type Terms = NonNullable<BookingView['buyerExchange']>
interface Quote { oldMinor: number, newMinor: number, feeMinor: number, dueMinor: number }
interface CardStep { kind: 'client-secret', provider: string, secret: string, publishableKey: string }
type Made = { state: 'exchanged', token: string | null, refundMinor: number, feeMinor: number }
  | { state: 'awaiting_payment', exchangeId: string, amountMinor: number, currency: string, expiresAt: number }

const props = defineProps<{ booking: BookingView, terms: Terms, headers: Record<string, string> }>()
const emit = defineEmits<{ exchanged: [{ token: string | null, refundMinor: number }], paid: [exchangeId: string] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { dateTime } = useDates()
const { money } = await useMoney()

const performanceId = ref<string | undefined>(undefined)
const chosen = ref<string[]>(props.booking.lines.map(l => l.id))
const quote = ref<Quote | null>(null)
const card = ref<CardStep | null>(null)
const exchangeId = ref<string | null>(null)
const busy = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const returnUrl = ref('')
onMounted(() => {
  returnUrl.value = window.location.href.split('?')[0]!
})

const choices = computed(() => props.terms.to.map(p => ({ label: dateTime(p.startsAt), value: p.performanceId })))
const body = computed(() => ({ performanceId: performanceId.value, ...(chosen.value.length < props.booking.lines.length ? { lineIds: chosen.value } : {}) }))
const kindOf = bookingLineName

watch([performanceId, chosen], () => {
  quote.value = null
  refusal.value = null
})

function toggle(id: string, on: boolean | 'indeterminate') {
  chosen.value = on === true ? [...chosen.value, id] : chosen.value.filter(x => x !== id)
}

async function call<T>(path: string, payload: Record<string, unknown>): Promise<T | null> {
  refusal.value = null
  busy.value = true
  try {
    return await $api<T>(`/api/box-office/orders/link/exchange${path}`, { method: 'POST', body: payload, headers: { ...props.headers, 'idempotency-key': crypto.randomUUID() } })
  }
  catch (e) {
    refusal.value = toRefusal(e)
    return null
  }
  finally {
    busy.value = false
  }
}

async function preview() {
  if (!performanceId.value || !chosen.value.length) return
  quote.value = await call<Quote>('', { ...body.value, preview: true })
}

async function swap() {
  if (!quote.value) return
  const made = await call<Made>('', { ...body.value, expectedDueMinor: quote.value.dueMinor })
  if (!made) return
  if (made.state === 'exchanged') return emit('exchanged', { token: made.token, refundMinor: made.refundMinor })
  exchangeId.value = made.exchangeId
  const next = await call<{ next: { kind: string, url?: string } }>('/pay', { exchangeId: made.exchangeId })
  if (!next) return
  if (next.next.kind === 'client-secret') card.value = next.next as unknown as CardStep
  else if ((next.next.kind === 'redirect' || next.next.kind === 'handoff') && next.next.url) await navigateTo(next.next.url, { external: true })
}

const outcome = computed(() => {
  const q = quote.value
  if (!q) return ''
  const currency = props.booking.currency
  const fee = q.feeMinor > 0 ? ` ${t('box-office.manage.swap.fee', { fee: money(q.feeMinor, currency) })}` : ''
  if (props.booking.state !== 'confirmed') return t('box-office.manage.swap.reserved', { amount: money(q.newMinor, currency) })
  if (q.dueMinor > 0) return t('box-office.manage.swap.to-pay', { amount: money(q.dueMinor, currency) }) + fee
  if (q.dueMinor < 0) return t('box-office.manage.swap.refund', { amount: money(-q.dueMinor, currency) }) + fee
  return t('box-office.manage.swap.even') + fee
})
</script>

<template>
  <section class="space-y-4">
    <h2 class="text-lg font-semibold">
      {{ t('box-office.manage.swap.title') }}
    </h2>
    <p class="text-sm text-muted">
      {{ terms.feeMinor > 0
        ? t('box-office.manage.swap.terms-fee', { until: dateTime(terms.until), fee: money(terms.feeMinor, booking.currency) })
        : t('box-office.manage.swap.terms', { until: dateTime(terms.until) }) }}
    </p>
    <RefusalNotice :refusal="refusal" />
    <PaymentsCardForm
      v-if="card"
      :next="card"
      :label="t('box-office.manage.swap.pay', { amount: money(quote?.dueMinor ?? 0, booking.currency) })"
      :return-url="`${returnUrl}?swap=${exchangeId}`"
      @submitted="emit('paid', exchangeId!)"
    />
    <template v-else>
      <UFormField
        :label="t('box-office.manage.swap.to')"
        name="performanceId"
      >
        <USelect
          v-model="performanceId"
          :items="choices"
          :placeholder="t('box-office.manage.swap.choose')"
          class="sm:w-80"
        />
      </UFormField>
      <fieldset
        v-if="booking.lines.length > 1"
        class="space-y-2"
      >
        <legend class="mb-2 text-sm">
          {{ t('box-office.manage.swap.which') }}
        </legend>
        <UCheckbox
          v-for="(line, i) in booking.lines"
          :key="line.id"
          :model-value="chosen.includes(line.id)"
          :label="t(kindOf(line) ? 'box-office.manage.cancel.line' : 'box-office.manage.cancel.line-plain', { n: i + 1, type: kindOf(line), price: line.amountMinor === 0 ? t('box-office.manage.free-price') : money(line.amountMinor, booking.currency) })"
          @update:model-value="toggle(line.id, $event)"
        />
      </fieldset>
      <p
        v-if="quote"
        class="text-sm"
        role="status"
      >
        {{ outcome }}
      </p>
      <div class="flex flex-wrap gap-2">
        <UButton
          v-if="!quote"
          color="neutral"
          variant="outline"
          :loading="busy"
          :disabled="!performanceId || !chosen.length"
          :label="t('box-office.manage.swap.check')"
          @click="preview"
        />
        <UButton
          v-else
          :loading="busy"
          :label="quote.dueMinor > 0 ? t('box-office.manage.swap.pay', { amount: money(quote.dueMinor, booking.currency) }) : t('box-office.manage.swap.button', { count: chosen.length })"
          @click="swap"
        />
      </div>
    </template>
  </section>
</template>
