<!-- Your meetings (GV-23.3, M4): every meeting the person was sent the agenda of, coming ones first,
     with their own attendance. Until a meeting starts they send or withdraw apologies here; a coming one
     opens its agenda, and one held online has its link. -->
<script setup lang="ts">
import type { MyMeeting } from '../../../../shared/governance'

const { t } = useT()
const { dateTime } = useDates()
const { offer } = useUndo()
const { act, refusal, busy } = useGovernanceAct()
const { data, status, error, refresh } = await useAPI<{ meetings: MyMeeting[] }>('/api/governance/meetings/mine', { key: 'governance:my-meetings' })
const showPast = ref(false)
const isPast = (m: MyMeeting) => m.past || m.state === 'cancelled'
const coming = computed(() => (data.value?.meetings ?? []).filter(m => !isPast(m)))
const past = computed(() => (data.value?.meetings ?? []).filter(isPast))
const line = (m: MyMeeting) => [dateTime(m.startsAt), m.where, m.bodyName].filter(Boolean).join(' · ')
const open = (m: MyMeeting) => m.state === 'agenda_sent' && !m.started && (m.mine === 'expected' || m.mine === 'apologies')
const meetingTo = (m: MyMeeting) => `/console/governance/meetings/${encodeURIComponent(m.id)}`
const TONES = { expected: 'neutral', present: 'success', apologies: 'warning', absent: 'danger' } as const

async function apologies(m: MyMeeting) {
  const sending = m.mine === 'expected'
  const send = (apologies: boolean) => act(`/api/governance/meetings/${encodeURIComponent(m.id)}/apologies`, { method: 'POST', body: { apologies } })
  if (!await send(sending)) return
  offer(t(sending ? 'governance.meeting-record.apologies-sent' : 'governance.meeting-record.apologies-withdrawn'), async () => (await send(!sending), await refresh()))
  await refresh()
}
</script>

<template>
  <PageFrame
    :title="t('governance.navigation.my-meetings.label')"
    :description="t('governance.my-meetings.help')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <RefusalNotice :refusal="refusal" />
      <EmptyState
        v-if="!data?.meetings.length"
        icon="i-lucide-calendar-days"
        :title="t('governance.my-meetings.none.title')"
        :description="t('governance.my-meetings.none.description')"
      />
      <div
        v-else
        class="space-y-4"
      >
        <RecordList
          v-if="coming.length"
          :label="t('governance.meetings.coming')"
        >
          <RecordListItem
            v-for="m in coming"
            :key="m.id"
            :to="meetingTo(m)"
            icon="i-lucide-calendar-days"
            :name="m.title"
            :description="line(m)"
          >
            <StatusBadge
              :tone="TONES[m.mine]"
              :label="t(m.mine === 'expected' ? 'governance.my-meetings.expected' : `governance.attendance.${m.mine}`)"
            />
            <template #trailing>
              <div class="flex gap-1">
                <UButton
                  v-if="open(m)"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  :loading="busy"
                  :label="t(m.mine === 'expected' ? 'governance.meeting-record.send-apologies' : 'governance.meeting-record.withdraw-apologies')"
                  :aria-label="t(m.mine === 'expected' ? 'governance.my-meetings.send-apologies-for' : 'governance.my-meetings.withdraw-apologies-for', { title: m.title })"
                  @click="apologies(m)"
                />
                <IconButton
                  v-if="m.onlineLink"
                  :to="m.onlineLink"
                  external
                  target="_blank"
                  icon="i-lucide-video"
                  size="sm"
                  :label="t('governance.my-meetings.join', { title: m.title })"
                />
                <IconButton
                  :to="m.calendar"
                  external
                  icon="i-lucide-calendar-plus"
                  size="sm"
                  :label="t('governance.my-meetings.add-to-calendar', { title: m.title })"
                />
              </div>
            </template>
          </RecordListItem>
        </RecordList>
        <p
          v-else
          class="text-sm text-muted"
        >
          {{ t('governance.meetings.none-coming') }}
        </p>
        <CollapsibleDivider
          v-model:open="showPast"
          :label="t('governance.meetings.past')"
          :count="past.length"
        />
        <RecordList
          v-if="showPast && past.length"
          :label="t('governance.meetings.past')"
        >
          <RecordListItem
            v-for="m in past"
            :key="m.id"
            icon="i-lucide-calendar-days"
            :name="m.title"
            :description="line(m)"
            muted
          >
            <StatusBadge
              :tone="m.state === 'cancelled' ? 'neutral' : TONES[m.mine]"
              :label="t(m.state === 'cancelled' ? 'governance.meeting-states.cancelled' : `governance.attendance.${m.mine}`)"
            />
          </RecordListItem>
        </RecordList>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
