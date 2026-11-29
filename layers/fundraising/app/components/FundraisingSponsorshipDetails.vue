<!-- A sponsorship's details beyond its summary: the contact, who looks after it, how the sponsor is
     thanked, and the terms before and after this one. -->
<script setup lang="ts">
import type { Sponsorship } from '../composables/useSponsorshipText'

const props = defineProps<{ sponsorship: Sponsorship }>()
const { t } = useT()
const facts = computed(() => [
  ...(props.sponsorship.companyName ? [{ label: t('fundraising.sponsorship.company'), value: props.sponsorship.companyName }] : []),
  { label: t('fundraising.sponsorship.contact-name'), value: props.sponsorship.contactName ?? t('fundraising.sponsorship.none') },
  { label: t('fundraising.sponsorship.contact-email'), value: props.sponsorship.contactEmail ?? t('fundraising.sponsorship.none') },
  { label: t('fundraising.sponsorship.looked-after-by'), value: props.sponsorship.lookedAfterName ?? t('fundraising.sponsorship.none') },
  { label: t('fundraising.sponsorship.thanks'), value: t(props.sponsorship.acknowledge ? 'fundraising.sponsorship.acknowledged' : 'fundraising.sponsorship.not-acknowledged') },
  { label: t('fundraising.sponsorship.link'), value: props.sponsorship.link ?? t('fundraising.sponsorship.none') },
])
</script>

<template>
  <div class="space-y-6">
    <FactStrip :facts="facts" />
    <p
      v-if="sponsorship.note"
      class="whitespace-pre-line text-sm"
    >
      {{ sponsorship.note }}
    </p>
    <div class="flex flex-wrap gap-2">
      <UButton
        v-if="sponsorship.renewalOfId"
        variant="outline"
        icon="i-lucide-arrow-left"
        :label="t('fundraising.sponsorship.previous-term')"
        :to="`/console/fundraising/sponsorships/${sponsorship.renewalOfId}`"
      />
      <UButton
        v-if="sponsorship.renewedById"
        variant="outline"
        trailing-icon="i-lucide-arrow-right"
        :label="t('fundraising.sponsorship.next-term')"
        :to="`/console/fundraising/sponsorships/${sponsorship.renewedById}`"
      />
    </div>
  </div>
</template>
