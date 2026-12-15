<!-- One meeting in a list: its title, when and which body, and its state. -->
<script setup lang="ts">
import type { MeetingRow } from '../../shared/governance'

defineProps<{ meeting: MeetingRow, to: string, description: string, muted?: boolean }>()
const { t } = useT()
</script>

<template>
  <RecordListItem
    :to="to"
    icon="i-lucide-calendar-days"
    :name="meeting.title"
    :description="description"
    :muted="muted"
  >
    <StatusBadge
      :tone="MEETING_TONES[meeting.state]"
      :label="t(`governance.meeting-states.${meeting.state}`)"
    />
  </RecordListItem>
</template>
