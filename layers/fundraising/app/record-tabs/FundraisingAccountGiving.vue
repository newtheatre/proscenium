<!-- The Giving tab on a person's account (FR-17): what they have given and how many gifts and declarations,
     then their gifts, each opening its own page, and their Gift Aid declarations for those who may see them. -->
<script setup lang="ts">
import { givenInAll } from '../../shared/giving'
import type { DonationLine } from '../composables/useDonationText'
import type { DeclarationLine } from '../components/FundraisingDeclarationList.vue'

const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { money } = useMoneyText()
const { data, status, error, refresh } = await useAPI<{ gifts: DonationLine[], declarations: DeclarationLine[] | null }>(() => `/api/fundraising/accounts/${props.recordId}/giving`, { key: `fundraising:account-giving:${props.recordId}` })
// What they have given, net of refunds, in gifts received; nothing is summed across currencies.
const facts = computed(() => {
  const given = givenInAll(data.value?.gifts ?? [])
  const declarations = data.value?.declarations
  return [
    ...(given ? [{ label: t('fundraising.account-giving.given'), value: money(given.minor, given.currency), strong: true }] : []),
    { label: t('fundraising.account-giving.gifts'), value: data.value?.gifts.length ?? 0 },
    ...(declarations ? [{ label: t('fundraising.account-giving.declarations'), value: declarations.length }] : []),
  ]
})
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <EmptyState
      v-if="!data?.gifts.length && !data?.declarations?.length"
      icon="i-lucide-hand-heart"
      :title="t('fundraising.account-giving.none')"
    />
    <div
      v-else
      class="space-y-6"
    >
      <FactStrip :facts="facts" />
      <PageSection
        v-if="data.gifts.length"
        :title="t('fundraising.account-giving.gifts')"
      >
        <FundraisingDonationList
          :donations="data.gifts"
          :label="t('fundraising.account-giving.gifts')"
          by-reference
        />
      </PageSection>
      <PageSection
        v-if="data.declarations?.length"
        :title="t('fundraising.account-giving.declarations')"
      >
        <FundraisingDeclarationList
          :declarations="data.declarations"
          :label="t('fundraising.account-giving.declarations')"
          flush
        />
      </PageSection>
    </div>
  </DataBoundary>
</template>
