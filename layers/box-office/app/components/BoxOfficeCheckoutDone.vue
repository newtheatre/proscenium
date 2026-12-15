<!-- What happened once the booking is made on Check and pay: booked, reserved, an email to confirm, or a
     payment still being processed. -->
<script setup lang="ts">
import type { CheckoutOutcome } from '../composables/useCheckout'

/** `sentTo`: the address the confirmation link went to, said back so a mistyped one is noticed. */
defineProps<{ outcome: CheckoutOutcome, currency?: string, sentTo: string }>()

const { t } = useT()
const { time } = useDates()
</script>

<template>
  <BoxOfficeBookingDone
    v-if="outcome.state === 'confirmed' || outcome.state === 'reserved'"
    :outcome="{ currency: currency, ...outcome }"
  />
  <UAlert
    v-else-if="outcome.state === 'confirm-email'"
    color="neutral"
    variant="subtle"
    icon="i-lucide-mail"
    :title="sentTo ? t('box-office.basket.done.confirm-email.sent-to', { address: sentTo }) : t('box-office.basket.done.confirm-email.body')"
    :description="outcome.expiresAt ? t('box-office.basket.done.confirm-email.until', { until: time(outcome.expiresAt) }) : t('box-office.basket.done.confirm-email.junk')"
  />
  <p v-else>
    {{ t(`box-office.basket.done.${outcome.state}.body`) }}
  </p>
</template>
