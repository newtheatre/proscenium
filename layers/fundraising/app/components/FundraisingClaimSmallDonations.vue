<!-- A claim's Small donations panel (SD5, SD6): the tax year, the small gifts, the limits that applied
     and the top-up, with the figure to type into Charities Online's small donations box. -->
<script setup lang="ts">
import type { SmallDonations } from '../composables/useClaimText'

const props = defineProps<{ small: SmallDonations, currency: string }>()
const { t } = useT()
const { money } = useMoneyText()
const rows = computed(() => {
  const s = props.small
  return [
    [t('fundraising.claim.small.tax-year'), s.taxYear!],
    [t('fundraising.claim.small.eligible'), money(s.eligibleMinor, props.currency)],
    [t('fundraising.claim.small.cap'), money(s.capMinor, props.currency)],
    [t('fundraising.claim.small.matching'), money(s.matchingMinor, props.currency)],
    ...(s.earlierMinor ? [[t('fundraising.claim.small.earlier'), money(s.earlierMinor, props.currency)]] : []),
    ...(s.deductedMinor ? [[t('fundraising.claim.small.deducted'), money(s.deductedMinor, props.currency)]] : []),
    [t('fundraising.claim.small.total'), money(s.totalMinor, props.currency)],
    [t('fundraising.claim.small.topup'), money(s.topupMinor, props.currency)],
  ]
})
</script>

<template>
  <PageSection
    :title="t('fundraising.claim.small.title')"
    :description="t('fundraising.claim.small.help')"
  >
    <dl class="grid gap-x-6 gap-y-3 sm:grid-cols-[14rem_1fr]">
      <template
        v-for="[label, value] in rows"
        :key="label"
      >
        <dt class="text-muted">
          {{ label }}
        </dt>
        <dd>{{ value }}</dd>
      </template>
    </dl>
  </PageSection>
</template>
