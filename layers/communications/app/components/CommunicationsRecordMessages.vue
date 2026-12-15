<!-- A Messages tab (core.record-tab; COM-21): the notices about a production and its performances, or one
     performance, and New notice with whom it goes to chosen from the ways to reach people about it. -->
<script setup lang="ts">
import type { RecordMessages } from '../../shared/views'

const props = defineProps<{ about: 'production' | 'performance', recordId: string }>()
const { t } = useT()
const { data, status, error, refresh } = await useAPI<RecordMessages>(() => `/api/communications/${props.about}s/${props.recordId}/messages`, { key: `communications:messages:${props.about}:${props.recordId}` })
const mayStart = computed(() => !!data.value?.canSend && !!data.value.choices.length)
const adding = ref(false)
const created = (id: string) => navigateTo(`/console/communications/notices/${id}`)
</script>

<template>
  <PageSection
    :title="t('communications.messages.title')"
    :description="t(`communications.messages.help.${about}`)"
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
        :description="t(mayStart ? 'communications.messages.empty-help' : `communications.messages.empty-help-read.${about}`)"
      />
      <CommunicationsNoticeLines
        v-else
        :notices="data.notices"
        flush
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
