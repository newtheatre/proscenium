<!-- A production's Messages tab (core.record-tab; COM-21): notices about it and its performances, and
     New notice with whom it goes to chosen from the ways to reach people about this production. -->
<script setup lang="ts">
import type { ProductionMessages } from '../../shared/views'

const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { data, status, error, refresh } = await useAPI<ProductionMessages>(() => `/api/communications/productions/${props.recordId}/messages`, { key: `communications:messages:${props.recordId}` })
const mayStart = computed(() => !!data.value?.canSend && !!data.value.choices.length)
const adding = ref(false)
const created = (id: string) => navigateTo(`/console/communications/notices/${id}`)
</script>

<template>
  <PageSection
    :title="t('communications.messages.title')"
    :description="t('communications.messages.help')"
  >
    <template
      v-if="mayStart"
      #actions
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
        :title="t('communications.messages.empty')"
        :description="t(mayStart ? 'communications.messages.empty-help' : 'communications.messages.empty-help-read')"
      />
      <CommunicationsNoticeLines
        v-else
        :notices="data.notices"
      />
    </DataBoundary>
    <CommunicationsNewNoticeDialog
      v-if="mayStart"
      v-model:open="adding"
      :choices="data!.choices"
      @created="created"
    />
  </PageSection>
</template>
