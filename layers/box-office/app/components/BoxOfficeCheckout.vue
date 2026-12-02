<!-- Check and pay (Box office specification, part 6; BO-10, BO-12, R-1, R-7): the seats held, the
     countdown, the lines and total, the buyer's details, then pay now or reserve and pay on arrival,
     as the theatre allows. The countdown is announced to screen readers at fixed points, not every
     second. When it runs out the seats are released and the buyer is offered to choose again. Once
     the booking is made, this step says what happened and forgets the basket. On its own page and in
     the booking drawer (`drawer`), where Change tickets and releasing go back a step in the drawer.
     Paying now, other modules' extras (such as a gift) are offered and added to the total. -->
<script setup lang="ts">
import { z } from 'zod'
import { useCheckout } from '../composables/useCheckout'

const props = defineProps<{ drawer?: boolean }>()
const emit = defineEmits<{ change: [], released: [], title: [title: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { time } = useDates()
const { money } = await useMoney()

const detailsForm = useTemplateRef('detailsForm')
const { remembered, basket, page, outcome, refusal, busy, card, checking, form, extras, added, headers, free, extraLines, payMinor, canPay, canReserve, detailsNeeded, ageMin, sentTo, pay, reserve, settle, loading, returnUrl } = useCheckout({
  async valid() {
    if (!detailsNeeded.value && ageMin.value === null) return true
    try {
      await detailsForm.value?.validate({})
      return true
    }
    catch {
      return false
    }
  },
  refused: r => detailsForm.value?.setErrors(fieldErrors(r)),
})

// The countdown: the seconds left, and a sentence for screen readers at fixed points only.
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now()
  }, 1000)
})
onBeforeUnmount(() => clearInterval(timer))
const left = computed(() => basket.value?.expiresAt ? Math.max(0, Math.floor((basket.value.expiresAt - now.value) / 1000)) : 0)
const lapsed = computed(() => !!basket.value && !outcome.value && (!['basket', 'awaiting_payment'].includes(basket.value.state) || left.value === 0))
const clock = computed(() => `${Math.floor(left.value / 60)}:${String(left.value % 60).padStart(2, '0')}`)
const announced = computed(() => {
  const minutes = Math.ceil(left.value / 60)
  return [10, 5, 2, 1].includes(minutes) && left.value % 60 === 0 ? t('box-office.basket.left-minutes', { count: minutes }) : null
})
const spoken = ref('')
watch(announced, (v) => {
  if (v) spoken.value = v
})

// Change tickets: back to Choose tickets with these choices filled; the seats stay held until the new
// choice is, and then this basket is let go. Cancel and release lets it go now.
function changeTickets() {
  if (!remembered.value) return
  if (props.drawer) return emit('change')
  return navigateTo({ path: remembered.value.back.split('?')[0], query: { change: '1' } })
}
async function release() {
  if (!basket.value || !remembered.value) return
  try {
    await $api(`/api/box-office/baskets/${encodeURIComponent(basket.value.orderId)}/release`, { method: 'POST', body: {}, headers: { 'x-basket-token': remembered.value.token } })
    const back = remembered.value.back
    forgetBasket()
    useToast().add({ title: t('box-office.basket.released'), color: 'success' })
    if (props.drawer) emit('released')
    else await navigateTo(back)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
// The buyer's details, checked as the reserve and checkout routes check them, beside each field.
const detailsSchema = computed(() => z.object({
  ...(detailsNeeded.value ? { name: z.string().trim().max(120), email: z.string().trim().email().max(254) } : {}), // not-policy: the routes' bounds
  ...(ageMin.value !== null ? { ageConfirmed: z.literal(true, { error: t('box-office.basket.age.needed') }) } : {}),
}))
// Whoever frames this step (its page, or the drawer) heads it with this.
const title = computed(() => (outcome.value ? t(`box-office.basket.done.${outcome.value.state}.title`) : free.value ? t('box-office.basket.title-free') : t('box-office.basket.title')))
watch(title, value => emit('title', value), { immediate: true })
</script>

<template>
  <div class="space-y-6">
    <p
      v-if="loading"
      class="text-muted"
    >
      {{ t('box-office.basket.loading') }}
    </p>

    <BoxOfficeCheckoutDone
      v-else-if="outcome"
      :outcome="outcome"
      :currency="basket?.currency"
      :sent-to="sentTo"
    />

    <EmptyState
      v-else-if="!basket"
      :title="t('box-office.basket.none.title')"
      :description="t('box-office.basket.none.description')"
      icon="i-lucide-shopping-basket"
    >
      <template
        v-if="!drawer"
        #actions
      >
        <UButton
          to="/whats-on"
          :label="t('box-office.basket.none.whats-on')"
        />
      </template>
    </EmptyState>

    <template v-else-if="lapsed">
      <UAlert
        color="warning"
        variant="subtle"
        icon="i-lucide-timer-off"
        role="alert"
        :title="t('box-office.basket.lapsed.title')"
        :description="t('box-office.basket.lapsed.description')"
      />
      <UButton
        :to="remembered?.back ?? '/'"
        :label="t('box-office.basket.lapsed.again')"
      />
    </template>

    <template v-else>
      <p
        class="flex items-center gap-2 font-medium"
        role="timer"
      >
        <UIcon name="i-lucide-timer" />
        <span>{{ t('box-office.basket.countdown', { time: clock }) }}</span>
      </p>
      <p
        class="sr-only"
        aria-live="polite"
      >
        {{ spoken }}
      </p>
      <BoxOfficeBasketMoreTime
        v-if="basket.state === 'basket' && basket.extendBy && left > 0 && left <= 60"
        :order-id="basket.orderId"
        :headers="headers"
        :by="basket.extendBy"
        @extended="basket = { ...basket, expiresAt: $event, extendBy: null }"
      />

      <BoxOfficeCheckoutSummary
        v-if="page"
        :basket="basket"
        :page="page"
        :extra-lines="extraLines"
        :pay-minor="payMinor"
        :age-min="ageMin"
        @change="changeTickets"
        @release="release"
      />

      <BoxOfficeCheckoutExtras
        v-if="!card && !checking && canPay && !free && basket.state === 'basket' && remembered"
        v-model="extras"
        :order-id="basket.orderId"
        :token="remembered.token"
        :amount-minor="basket.totalMinor"
        :locked="busy"
        @added="added = $event"
      />
      <BoxOfficeCheckoutAccess v-if="basket.state === 'basket' && !card && !checking" />
      <p
        v-if="checking"
        class="flex items-center gap-2"
        role="status"
      >
        <UIcon
          name="i-lucide-loader-circle"
          class="animate-spin"
        />
        {{ t('box-office.basket.checking') }}
      </p>
      <div
        v-else-if="card"
        class="space-y-4"
      >
        <RefusalNotice :refusal="refusal" />
        <PaymentsCardForm
          :next="card"
          :label="t('box-office.basket.pay', { amount: money(payMinor, basket.currency) })"
          :return-url="returnUrl"
          @submitted="settle"
        />
      </div>
      <UForm
        v-else
        ref="detailsForm"
        class="space-y-4"
        :schema="detailsSchema"
        :state="form"
        novalidate
        @submit="canPay ? pay() : reserve()"
      >
        <RefusalNotice :refusal="refusal" />
        <BoxOfficeCheckoutDetails
          v-model="form"
          :age-min="ageMin"
        />
        <!-- What the buyer agrees to by booking: the policy the box office declares (/policies/tickets). -->
        <p class="text-sm text-muted">
          {{ t('box-office.basket.terms.before') }}
          <ULink
            to="/policies/tickets"
            target="_blank"
            class="underline underline-offset-2"
          >{{ t('box-office.basket.terms.link') }}</ULink>{{ t('box-office.basket.terms.after') }}
        </p>
        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="canPay"
            type="submit"
            size="xl"
            class="justify-center max-sm:w-full"
            :loading="busy"
            :label="free ? t('box-office.basket.confirm') : t('box-office.basket.pay', { amount: money(payMinor, basket.currency) })"
          />
          <UButton
            v-if="canReserve"
            :type="canPay ? 'button' : 'submit'"
            size="xl"
            class="justify-center max-sm:w-full"
            :color="canPay ? 'neutral' : 'primary'"
            :variant="canPay ? 'outline' : 'solid'"
            :loading="busy"
            :label="t('box-office.basket.reserve', { amount: money(basket.totalMinor, basket.currency) })"
            @click="canPay ? reserve() : undefined"
          />
        </div>
        <p
          v-if="canReserve"
          class="text-sm text-muted"
        >
          {{ t('box-office.basket.reserve-help', { until: basket.expiresAt ? time(basket.expiresAt) : '' }) }}
        </p>
        <p
          v-if="canReserve && canPay && extras.length"
          class="text-sm text-muted"
        >
          {{ t('box-office.basket.extras-pay-now') }}
        </p>
      </UForm>
    </template>
  </div>
</template>
