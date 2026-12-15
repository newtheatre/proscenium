<!-- Attendance (GV-23.4, M3 to M5): everyone sent the agenda, and anyone added since. Apologies come in
     until the start; from the start a manager marks each person present, sent apologies or absent, and
     the quorum line counts the body's holders who are present. -->
<script setup lang="ts">
import { ATTENDANCE } from '../../shared/governance'
import type { AttendanceRow, AttendanceStatus, MeetingDetail } from '../../shared/governance'

const props = defineProps<{ detail: MeetingDetail, busy: boolean }>()
const emit = defineEmits<{ mark: [accountId: string, status: AttendanceStatus], add: [accountId: string] }>()
const { t } = useT()
const m = computed(() => props.detail.meeting)
const open = computed(() => m.value.started && (m.value.state === 'agenda_sent' || m.value.state === 'held'))
const addable = computed(() => m.value.state === 'agenda_sent' || m.value.state === 'held')
const statusItems = computed(() => ATTENDANCE.map(value => ({ value, label: t(`governance.attendance.${value}`) })))
const TONES: Record<AttendanceStatus, 'neutral' | 'success' | 'warning' | 'danger'> = { expected: 'neutral', present: 'success', apologies: 'warning', absent: 'danger' }
const present = computed(() => props.detail.attendance.filter(a => a.expected && a.status === 'present').length)
const quorumLine = computed(() => {
  const q = m.value.quorum
  if (!q) return t('governance.attendance.no-quorum')
  return t(present.value >= q ? 'governance.attendance.quorate' : 'governance.attendance.inquorate', { present: present.value, needed: q })
})
const statusName = (a: AttendanceRow) => `${t('governance.attendance.status-of', { name: a.name })}: ${t(`governance.attendance.${a.status}`)}`
const adding = ref<string | undefined>()
function add() {
  if (!adding.value) return
  emit('add', adding.value)
  adding.value = undefined
}
const optionsPath = computed(() => `/api/governance/meetings/options?bodyId=${encodeURIComponent(m.value.bodyId)}`)
</script>

<template>
  <PageSection
    :title="t('governance.attendance.heading')"
    :description="quorumLine"
  >
    <EmptyState
      v-if="!detail.attendance.length"
      icon="i-lucide-users"
      :title="t('governance.attendance.none')"
      :description="m.state === 'draft' ? t('governance.attendance.before-agenda') : undefined"
    />
    <RecordList
      v-else
      :label="t('governance.attendance.heading')"
      flush
    >
      <RecordListItem
        v-for="a in detail.attendance"
        :key="a.accountId"
        icon="i-lucide-user-round"
        :name="a.name"
        :description="a.expected ? undefined : t('governance.attendance.guest')"
      >
        <USelect
          v-if="open"
          :model-value="a.status"
          :items="statusItems"
          :aria-label="statusName(a)"
          :disabled="busy"
          class="w-40"
          @update:model-value="(s: AttendanceStatus) => emit('mark', a.accountId, s)"
        />
        <StatusBadge
          v-else
          :tone="TONES[a.status]"
          :label="t(`governance.attendance.${a.status}`)"
        />
      </RecordListItem>
    </RecordList>
    <div
      v-if="addable"
      class="flex flex-wrap items-end gap-2"
    >
      <UFormField
        :label="t('governance.attendance.add')"
        :help="t('governance.attendance.add-help')"
        class="min-w-64 flex-1"
      >
        <PersonPicker
          v-model="adding"
          :endpoint="optionsPath"
          :exclude="detail.attendance.map(a => a.accountId)"
        />
      </UFormField>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-user-plus"
        :label="t('governance.attendance.add-button')"
        :disabled="!adding || busy"
        @click="add"
      />
    </div>
  </PageSection>
</template>
