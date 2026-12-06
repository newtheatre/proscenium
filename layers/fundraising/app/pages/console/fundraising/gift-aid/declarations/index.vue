<!-- Declarations (C9): Gift Aid declarations newest first, searched by name or postcode; in force or
     ended. Those who may enter a signed paper form do it from here. -->
<script setup lang="ts">
import { refDebounced } from '@vueuse/core'
import type { DeclarationLine as Line } from '../../../../../components/FundraisingDeclarationList.vue'

const { t } = useT()
const route = useRoute()
const router = useRouter()
// The search lives in the address as ?q=, so Back and a shared link keep it.
const query = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (q: string) => { void router.replace({ query: { ...route.query, q: q || undefined } }) },
})
const searching = ref(!!query.value)
const debounced = refDebounced(query, 300) // not-policy: a pause in typing
const params = computed(() => ({ q: debounced.value || undefined }))
const { data, status, error, refresh } = await useAPI<{ declarations: Line[], canManage: boolean, canSearch: boolean, offer: GiftAidOffer | null }>('/api/fundraising/declarations', { key: 'fundraising:declarations', query: params })
const entering = ref(false)
function clearSearch() {
  query.value = ''
  searching.value = false
}
</script>

<template>
  <PageFrame :title="t('fundraising.navigation.gift-aid.label')">
    <template #primary>
      <SearchToggle
        v-if="data?.declarations.length || query"
        v-model="query"
        v-model:open="searching"
        :label="t('fundraising.declaration.search')"
      />
      <UButton
        v-if="data?.canManage && data.offer"
        icon="i-lucide-plus"
        :label="t('fundraising.declaration.paper')"
        :ui="{ label: searching ? 'max-sm:sr-only' : '' }"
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
        v-if="!data?.declarations.length && debounced"
        icon="i-lucide-search-x"
        :title="t('fundraising.declaration.no-match', { search: debounced.trim() })"
        :action="{ label: t('fundraising.declaration.clear-search'), icon: 'i-lucide-x', color: 'neutral', variant: 'outline', onClick: clearSearch }"
      />
      <EmptyState
        v-else-if="!data?.declarations.length"
        icon="i-lucide-receipt-pound-sterling"
        :title="t('fundraising.declaration.empty')"
        :description="t('fundraising.declaration.empty-help')"
      />
      <FundraisingDeclarationList
        v-else
        :declarations="data.declarations"
        :label="t('fundraising.navigation.gift-aid.label')"
      />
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
