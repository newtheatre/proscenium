<!-- S4 Notices: each with what it is about and why. Those still to go come first; cancelled ones sit
     below a divider. A new notice opens in a window (also from the quick action) and then its own page. -->
<script setup lang="ts">
import type { NoticeLine } from '../../../../../shared/views'

const { t } = useT()
const route = useRoute()
const { data, status, error, refresh } = await useAPI<{ notices: NoticeLine[], canSend: boolean }>('/api/communications/campaigns', { key: 'communications:notices' })
const canSend = computed(() => data.value?.canSend ?? false)
const adding = ref(route.query.new === '1')
const created = (id: string) => navigateTo(`/console/communications/notices/${id}`)
</script>

<template>
  <PageFrame
    :title="t('communications.navigation.notices.label')"
    :description="t('communications.notices.help')"
  >
    <template
      v-if="canSend"
      #primary
    >
      <UButton
        :label="t('communications.notices.new')"
        icon="i-lucide-plus"
        @click="adding = true"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.notices.length"
        icon="i-lucide-megaphone"
        :title="t('communications.notices.empty')"
        :description="t('communications.notices.empty-help')"
        :action="canSend ? { label: t('communications.notices.new'), icon: 'i-lucide-plus', onClick: () => { adding = true } } : undefined"
      />
      <CommunicationsNoticeLines
        v-else
        :notices="data.notices"
      />
    </DataBoundary>
    <CommunicationsNewNoticeDialog
      v-if="canSend"
      v-model:open="adding"
      @created="created"
    />
  </PageFrame>
</template>
