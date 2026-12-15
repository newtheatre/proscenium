<!-- Payments that arrived in the bank against a grant or a sponsorship, newest last, or why there are none. -->
<script setup lang="ts">
export interface BankPayment { intentId: string, amountMinor: number, currency: string, at: number, takenByName: string | null }
defineProps<{ payments: BankPayment[], emptyHelp: string }>()
const { t } = useT()
const { money } = useMoneyText()
const { dateTime } = useDates()
</script>

<template>
  <EmptyState
    v-if="!payments.length"
    icon="i-lucide-banknote"
    :title="t('fundraising.grant.payments-empty')"
    :description="emptyHelp"
  />
  <RecordList
    v-else
    :label="t('fundraising.grant.payments')"
  >
    <RecordListItem
      v-for="p in payments"
      :key="p.intentId"
      icon="i-lucide-banknote"
      :name="dateTime(p.at)"
      :description="p.takenByName ? t('fundraising.grant.payment-by', { name: p.takenByName }) : undefined"
    >
      <span class="ms-auto font-medium tabular-nums text-highlighted">{{ money(p.amountMinor, p.currency) }}</span>
    </RecordListItem>
  </RecordList>
</template>
