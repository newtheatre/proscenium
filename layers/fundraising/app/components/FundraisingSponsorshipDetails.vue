<!-- A sponsorship's details beyond its summary: the contact, who looks after it, how the sponsor is
     thanked, why it was withdrawn, and the terms before and after this one. -->
<script setup lang="ts">
import type { Sponsorship } from '../composables/useSponsorshipText'

const props = defineProps<{ sponsorship: Sponsorship }>()
const { t } = useT()
const none = () => t('fundraising.sponsorship.none')
const facts = computed(() => {
  const s = props.sponsorship
  return [
    ...(s.companyName ? [{ label: t('fundraising.sponsorship.company'), value: s.companyName, to: s.companyId ? `/console/companies/${s.companyId}` : undefined }] : []),
    { label: t('fundraising.sponsorship.contact-name'), value: s.contactName ?? none() },
    { label: t('fundraising.sponsorship.contact-email'), value: s.contactEmail ?? none(), to: s.contactEmail ? `mailto:${s.contactEmail}` : undefined },
    { label: t('fundraising.sponsorship.looked-after-by'), value: s.lookedAfterName ?? none() },
    { label: t('fundraising.sponsorship.thanks'), value: t(s.acknowledge ? 'fundraising.sponsorship.acknowledged' : 'fundraising.sponsorship.not-acknowledged') },
    { label: t('fundraising.sponsorship.link'), value: s.link ?? none(), to: s.link ?? undefined },
  ]
})
</script>

<template>
  <div class="space-y-6">
    <FactStrip :facts="facts" />
    <UAlert
      v-if="sponsorship.withdrawReason"
      color="neutral"
      variant="subtle"
      icon="i-lucide-message-square"
      :title="t('fundraising.sponsorship.withdraw-reason')"
      :description="sponsorship.withdrawReason"
    />
    <p
      v-if="sponsorship.note"
      class="whitespace-pre-line text-sm"
    >
      {{ sponsorship.note }}
    </p>
    <div
      v-if="sponsorship.renewalOfId || sponsorship.renewedById"
      class="flex flex-wrap gap-2"
    >
      <UButton
        v-if="sponsorship.renewalOfId"
        color="neutral"
        variant="outline"
        icon="i-lucide-arrow-left"
        :label="t('fundraising.sponsorship.previous-term')"
        :to="`/console/fundraising/sponsorships/${sponsorship.renewalOfId}`"
      />
      <UButton
        v-if="sponsorship.renewedById"
        color="neutral"
        variant="outline"
        trailing-icon="i-lucide-arrow-right"
        :label="t('fundraising.sponsorship.next-term')"
        :to="`/console/fundraising/sponsorships/${sponsorship.renewedById}`"
      />
    </div>
  </div>
</template>
