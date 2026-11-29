<!-- Declarations (C9): Gift Aid declarations newest first, searched by name or postcode; in force or
     ended. Those who may enter a signed paper form do it from here. -->
<script setup lang="ts">
import { refDebounced } from '@vueuse/core'

interface Line { id: string, title: string | null, firstName: string, lastName: string, postcode: string | null, overseas: number, kind: 'single' | 'enduring', madeOn: string, method: string, endsOn: string | null, endReason: string | null }

const { t } = useT()
const { day } = useDates()
const query = ref('')
const searching = ref(false)
const debounced = refDebounced(query, 300) // not-policy: a pause in typing
const params = computed(() => ({ q: debounced.value || undefined }))
const { data, status, error, refresh } = await useAPI<{ declarations: Line[], canManage: boolean, canSearch: boolean, offer: GiftAidOffer | null }>('/api/fundraising/declarations', { key: 'fundraising:declarations', query: params })
const entering = ref(false)
const name = (d: Line) => [d.title, d.firstName, d.lastName].filter(Boolean).join(' ')
const line = (d: Line) => [t(`fundraising.declaration.kinds.${d.kind}`), day(d.madeOn), d.overseas ? t('fundraising.declaration.overseas') : d.postcode].filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame :title="t('fundraising.navigation.gift-aid.label')">
    <template #primary>
      <SearchToggle
        v-model="query"
        v-model:open="searching"
        :label="t('fundraising.declaration.search')"
      />
      <UButton
        v-if="data?.canManage && data.offer"
        icon="i-lucide-plus"
        :label="t('fundraising.declaration.paper')"
        @click="entering = true"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.declarations.length"
        icon="i-lucide-receipt-pound-sterling"
        :title="t('fundraising.declaration.empty')"
        :description="t('fundraising.declaration.empty-help')"
      />
      <RecordList
        v-else
        :label="t('fundraising.navigation.gift-aid.label')"
      >
        <RecordListItem
          v-for="d in data.declarations"
          :key="d.id"
          :to="`/console/fundraising/gift-aid/declarations/${d.id}`"
          icon="i-lucide-file-signature"
          :name="name(d)"
          :description="line(d)"
        >
          <StatusBadge
            v-if="d.endsOn"
            tone="neutral"
            :label="t('fundraising.declaration.ended-on', { date: day(d.endsOn) })"
          />
        </RecordListItem>
      </RecordList>
    </DataBoundary>
    <FundraisingDeclarationFormDialog
      v-if="data?.canManage && data.offer"
      v-model:open="entering"
      :offer="data.offer"
      :can-search="data.canSearch"
      @saved="id => navigateTo(`/console/fundraising/gift-aid/declarations/${id}`)"
    />
  </PageFrame>
</template>
