<!-- What the meeting's page says above its agenda: why it was cancelled or its agenda went out late,
     the quorum once held (M5), and the reader's own apologies (M4). -->
<script setup lang="ts">
import type { MeetingDetail } from '../../shared/governance'

const props = defineProps<{ detail: MeetingDetail }>()
const { t } = useT()
const m = computed(() => props.detail.meeting)
const quorum = computed(() => {
  if (m.value.quorumMet === null || (m.value.state !== 'held' && m.value.state !== 'minutes_approved')) return null
  return m.value.quorumMet ? t('governance.meeting-record.was-quorate') : t('governance.meeting-record.was-inquorate')
})
</script>

<template>
  <div
    v-if="m.state === 'cancelled' || m.lateNoticeReason || quorum || detail.access.mine === 'apologies'"
    class="space-y-2"
  >
    <UAlert
      v-if="m.state === 'cancelled'"
      color="neutral"
      variant="subtle"
      icon="i-lucide-calendar-off"
      :title="t('governance.meeting-record.cancelled-title')"
      :description="m.cancelReason ?? undefined"
    />
    <UAlert
      v-if="m.lateNoticeReason && m.state !== 'cancelled'"
      color="neutral"
      variant="subtle"
      icon="i-lucide-clock-alert"
      :title="t('governance.meeting-record.late-title')"
      :description="m.lateNoticeReason"
    />
    <UAlert
      v-if="quorum"
      :color="m.quorumMet ? 'success' : 'warning'"
      variant="subtle"
      icon="i-lucide-users"
      :title="quorum"
    />
    <UAlert
      v-if="detail.access.mine === 'apologies' && m.state === 'agenda_sent'"
      color="neutral"
      variant="subtle"
      icon="i-lucide-calendar-x"
      :title="t('governance.meeting-record.your-apologies')"
    />
  </div>
</template>
