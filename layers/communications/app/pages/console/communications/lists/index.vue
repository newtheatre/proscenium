<!-- S6 Lists: every mailing list with who it is for, how people join and how many are on it.
     Archived lists sit below a divider. A new list opens in a window and then its own page. -->
<script setup lang="ts">
import type { ListSummary } from '../../../../../shared/views'

const { t } = useT()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ lists: ListSummary[], canManage: boolean }>('/api/communications/lists', { key: 'communications:lists' })
const active = computed(() => (data.value?.lists ?? []).filter(l => l.state === 'active'))
const archived = computed(() => (data.value?.lists ?? []).filter(l => l.state === 'archived'))
const describe = (l: ListSummary) => [
  t(`communications.lists.side.${l.side}`),
  t(`communications.lists.join.${l.joinMode}`),
  t('communications.lists.subscribed-count', { count: l.counts.subscribed }),
  l.counts.pending ? t('communications.lists.pending-count', { count: l.counts.pending }) : null,
].filter(Boolean).join(' · ')

const adding = ref(false)
async function created(id: string, name: string) {
  toast.add({ title: t('communications.lists.created', { name }), color: 'success' })
  await navigateTo(`/console/communications/lists/${id}`)
}
</script>

<template>
  <PageFrame
    :title="t('communications.navigation.lists.label')"
    :description="t('communications.lists.help')"
  >
    <template
      v-if="data?.canManage"
      #primary
    >
      <UButton
        :label="t('communications.lists.new')"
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
        v-if="!data?.lists.length"
        icon="i-lucide-mail"
        :title="t('communications.lists.empty')"
        :description="t('communications.lists.empty-help')"
        :action="data?.canManage ? { label: t('communications.lists.new'), icon: 'i-lucide-plus', onClick: () => { adding = true } } : undefined"
      />
      <div
        v-else
        class="space-y-4"
      >
        <RecordList
          v-if="active.length"
          :label="t('communications.navigation.lists.label')"
        >
          <RecordListItem
            v-for="l in active"
            :key="l.id"
            :to="`/console/communications/lists/${l.id}`"
            icon="i-lucide-mail"
            :name="l.name"
            :description="describe(l)"
          />
        </RecordList>
        <CollapsibleDivider
          v-if="archived.length"
          :label="t('communications.lists.archived')"
          :count="archived.length"
        >
          <RecordList :label="t('communications.lists.archived')">
            <RecordListItem
              v-for="l in archived"
              :key="l.id"
              :to="`/console/communications/lists/${l.id}`"
              icon="i-lucide-mail"
              :name="l.name"
              :description="describe(l)"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <CommunicationsNewListDialog
      v-model:open="adding"
      @created="created"
    />
  </PageFrame>
</template>
