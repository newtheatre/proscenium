<!-- A message's published versions, newest first (C-31): when each was published and whether it went
     back to the shipped words. Any can be copied into the editor to publish again. -->
<script setup lang="ts">
import type { TemplateView } from '../../server/notifications/templates'

defineProps<{ versions: TemplateView['versions'] }>()
const emit = defineEmits<{ load: [version: TemplateView['versions'][number]] }>()
const { t } = useT()
const { dateTime } = useDates()
</script>

<template>
  <EmptyState
    v-if="!versions.length"
    icon="i-lucide-history"
    :title="t('core.messages.versions.none')"
  />
  <RecordList
    v-else
    :label="t('core.messages.versions.title')"
  >
    <RecordListItem
      v-for="(version, i) in versions"
      :key="version.id"
      :name="t('core.messages.versions.name', { version: version.version })"
      :description="[dateTime(version.createdAt), version.useShipped ? t('core.messages.versions.shipped') : version.subject].join(' · ')"
    >
      <StatusBadge
        v-if="i === 0"
        tone="success"
        :label="t('core.messages.versions.in-use')"
      />
      <UButton
        :label="t('core.messages.versions.load')"
        color="neutral"
        variant="outline"
        size="sm"
        @click="emit('load', version)"
      />
    </RecordListItem>
  </RecordList>
</template>
