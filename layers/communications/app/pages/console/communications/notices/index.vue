<!-- S4 Notices: each with what it is about and why. Those still to go come first; cancelled ones sit
     below a divider. A new notice opens in a window and then its own page. -->
<script setup lang="ts">
import type { NoticeLine } from '../../../../../shared/views'

const { t } = useT()
const { dateTime } = useDates()
const { data, status, error, refresh } = await useAPI<{ notices: NoticeLine[], canSend: boolean }>('/api/communications/campaigns', { key: 'communications:notices' })
const canSend = computed(() => data.value?.canSend ?? false)
const open = computed(() => (data.value?.notices ?? []).filter(n => n.state !== 'cancelled'))
const cancelled = computed(() => (data.value?.notices ?? []).filter(n => n.state === 'cancelled'))
const describe = (n: NoticeLine) => [
  t(`communications.notices.state.${n.state}`),
  n.aboutTitle,
  n.reason ? t(`communications.notices.reason.${n.reason}`) : null,
  n.state === 'sent' ? t('communications.notices.handed-count', { count: n.handed }) : dateTime(n.when),
].filter(Boolean).join(' · ')
const adding = ref(false)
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
      <div
        v-else
        class="space-y-4"
      >
        <RecordList
          v-if="open.length"
          :label="t('communications.navigation.notices.label')"
        >
          <RecordListItem
            v-for="n in open"
            :key="n.id"
            :to="`/console/communications/notices/${n.id}`"
            icon="i-lucide-megaphone"
            :name="n.name"
            :description="describe(n)"
          />
        </RecordList>
        <CollapsibleDivider
          v-if="cancelled.length"
          :label="t('communications.notices.cancelled')"
          :count="cancelled.length"
        >
          <RecordList :label="t('communications.notices.cancelled')">
            <RecordListItem
              v-for="n in cancelled"
              :key="n.id"
              :to="`/console/communications/notices/${n.id}`"
              icon="i-lucide-megaphone"
              :name="n.name"
              :description="describe(n)"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <CommunicationsNewNoticeDialog
      v-if="canSend"
      v-model:open="adding"
      @created="created"
    />
  </PageFrame>
</template>
