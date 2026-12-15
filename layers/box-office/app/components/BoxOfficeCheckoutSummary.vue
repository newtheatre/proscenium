<!-- The tickets held on Check and pay: the show, each kind of ticket at its price, any promo code, fee and
     extras, the total, and the ways to change the tickets or let them go. -->
<script setup lang="ts">
import type { CheckoutBasket, CheckoutPage } from '../composables/useCheckout'

/** `payMinor`: what paying now comes to; `ageMin`: the age everyone using the tickets must be, if any. */
const props = defineProps<{ basket: CheckoutBasket, page: CheckoutPage, extraLines: { label: string, amountMinor: number }[], payMinor: number, ageMin: number | null }>()
const emit = defineEmits<{ change: [], release: [] }>()

const { t } = useT()
const { dateTime } = useDates()
const { money } = await useMoney()

// The part of the house is named only when the show prices more than one, and the kind of ticket
// not at all where there is only one to book, as Choose tickets shows it.
const names = computed(() => new Map(props.page.bands.flatMap(b => b.types.map((type) => {
  const only = props.page.bands.length === 1 && !type.unmet && b.types.filter(x => !x.unmet).length === 1
  return [`${b.bandId} ${type.ticketTypeId}`, only ? '' : props.page.bands.length > 1 ? `${b.name}, ${type.name}` : type.name]
}))))
// Each line at its price before any promo code, which then has a line of its own above the total; a
// pass paid for with this booking (bought here, or an earlier one still owed) comes first.
const lines = computed(() => checkoutLines(props.basket, names.value, props.basket.passSales ?? [], s =>
  t(s.fresh ? 'box-office.basket.pass-sale' : 'box-office.basket.pass-owed', { name: s.name, price: s.priceName })))
// An amount, or Free when there is nothing to pay.
const amount = (minor: number) => (minor === 0 ? t('box-office.basket.free') : money(minor, props.basket.currency))
</script>

<template>
  <section
    class="space-y-2"
  >
    <h2 class="text-lg font-semibold">
      {{ page.production.title }}
    </h2>
    <p class="text-sm text-muted">
      {{ t('box-office.book.when', { when: dateTime(page.performance.startsAt), venue: page.performance.venue }) }}
    </p>
    <p
      v-if="ageMin !== null"
      class="flex items-center gap-2 text-sm font-medium"
    >
      <UIcon
        name="i-lucide-id-card"
        class="shrink-0"
      />
      {{ t('box-office.book.age.restricted', { age: ageMin }) }}
    </p>
    <ul class="divide-y divide-default">
      <li
        v-for="line in lines"
        :key="line.key"
        class="flex justify-between py-2"
      >
        <span>{{ ticketsLine(t, line.count, line.label) }}</span>
        <span class="tabular-nums">{{ amount(line.amountMinor) }}</span>
      </li>
      <li
        v-if="basket.promo"
        class="flex justify-between py-2"
      >
        <span>{{ t('box-office.basket.promo', { code: basket.promo.code }) }}</span>
        <span class="tabular-nums">{{ t('box-office.basket.saving', { amount: money(basket.promo.savingMinor, basket.currency) }) }}</span>
      </li>
      <li
        v-if="basket.bookingFeeMinor"
        class="flex justify-between py-2"
      >
        <span>{{ t('box-office.basket.booking-fee') }}</span>
        <span class="tabular-nums">{{ money(basket.bookingFeeMinor, basket.currency) }}</span>
      </li>
      <li
        v-for="line in extraLines"
        :key="`extra ${line.label}`"
        class="flex justify-between py-2"
      >
        <span>{{ line.label }}</span>
        <span class="tabular-nums">{{ money(line.amountMinor, basket.currency) }}</span>
      </li>
    </ul>
    <p class="flex justify-between font-semibold">
      <span>{{ t('box-office.basket.total') }}</span>
      <span class="tabular-nums">{{ amount(payMinor) }}</span>
    </p>
    <div class="flex flex-wrap gap-2 pt-2">
      <UButton
        v-if="basket.state === 'basket'"
        color="neutral"
        variant="outline"
        icon="i-lucide-pencil"
        :label="t('box-office.basket.change')"
        @click="emit('change')"
      />
      <UButton
        v-if="basket.state === 'basket'"
        color="neutral"
        variant="ghost"
        loading-auto
        :label="t('box-office.basket.release')"
        @click="emit('release')"
      />
    </div>
  </section>
</template>
