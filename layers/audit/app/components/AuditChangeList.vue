<!-- Changes linked to the one on screen (what led to it, what it caused), each opening its own page. -->
<script setup lang="ts">
import type { Activity } from '../../shared/activity'

defineProps<{ changes: Activity[], label: string }>()
const { dateTime } = useDates()
const words = useAuditWords()
</script>

<template>
  <RecordList
    flush
    :label="label"
  >
    <RecordListItem
      v-for="c in changes"
      :key="c.id"
      :to="`/admin/audit/${c.id}`"
      icon="i-lucide-git-commit-horizontal"
      :name="words.headline(c)"
      :description="`${words.who(c)} · ${dateTime(c.at)}`"
    />
  </RecordList>
</template>
