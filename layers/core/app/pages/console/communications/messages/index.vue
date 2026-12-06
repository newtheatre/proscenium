<!-- Message types (C-31): every message a module on sends in words it ships, grouped by module, with
     whether the theatre's own wording is in use. Needs core.template.edit. -->
<script setup lang="ts">
import type { MessageTypeView } from '../../../../../server/notifications/templates'

const { t } = useT()
const { nameOf } = useModuleWords()
const { data, status, error, refresh } = await useAPI<{ types: MessageTypeView[] }>('/api/core/messages', { key: 'core:messages' })

const groups = computed(() => {
  const byModule = new Map<string, MessageTypeView[]>()
  for (const type of data.value?.types ?? []) byModule.set(type.module, [...byModule.get(type.module) ?? [], type])
  return [...byModule].map(([module, types]) => ({ module, name: nameOf(module), types })).sort((a, b) => a.name.localeCompare(b.name))
})

function describe(type: MessageTypeView): string {
  return [t(`core.messages.side.${type.side}`), t(`core.messages.category.${type.category}`), type.channels.map(c => t(`core.messages.channel.${c}`)).join(t('core.messages.and'))].join(' · ')
}
</script>

<template>
  <PageFrame
    :title="t('core.messages.title')"
    :description="t('core.messages.description')"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!groups.length"
        icon="i-lucide-mail"
        :title="t('core.messages.empty')"
      />
      <PageSection
        v-for="group in groups"
        :key="group.module"
        :title="group.name"
      >
        <RecordList
          :label="group.name"
          flush
        >
          <RecordListItem
            v-for="type in group.types"
            :key="type.id"
            :name="type.subject"
            :to="`/console/communications/messages/${type.id}`"
            :description="describe(type)"
          >
            <StatusBadge
              v-if="type.draft"
              tone="warning"
              :label="t('core.messages.state.draft')"
            />
            <StatusBadge
              :tone="type.own ? 'info' : 'neutral'"
              :label="t(type.own ? 'core.messages.state.own' : 'core.messages.state.shipped')"
            />
          </RecordListItem>
        </RecordList>
      </PageSection>
    </DataBoundary>
  </PageFrame>
</template>
