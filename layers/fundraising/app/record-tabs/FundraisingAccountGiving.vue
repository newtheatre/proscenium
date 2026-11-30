<!-- The Giving tab on a person's account (FR-17): their gifts, each opening its own page, and their
     Gift Aid declarations for those who may see them. -->
<script setup lang="ts">
import type { DonationLine } from '../composables/useDonationText'
import type { DeclarationLine } from '../components/FundraisingDeclarationList.vue'

const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { data, status, error, refresh } = await useAPI<{ gifts: DonationLine[], declarations: DeclarationLine[] | null }>(() => `/api/fundraising/accounts/${props.recordId}/giving`, { key: `fundraising:account-giving:${props.recordId}` })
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
      <FundraisingDonationList
        v-if="data.gifts.length"
        :donations="data.gifts"
        :label="t('fundraising.navigation.donations.label')"
      />
      <FundraisingDeclarationList
        v-if="data.declarations?.length"
        :declarations="data.declarations"
        :label="t('fundraising.account-giving.declarations')"
      />
    </div>
  </DataBoundary>
</template>
