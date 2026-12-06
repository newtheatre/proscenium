<!-- Meetings (GV-23): every meeting of the bodies the person may see, the coming ones first and soonest
     first; a past one stays up there until its minutes are approved. Cancelled and minuted ones sit below
     a divider, latest first. Drafts show to managers only. -->
<script setup lang="ts">
import type { MeetingRow } from '../../../../../shared/governance'

definePageMeta({ layout: 'console' })

interface Listing { meetings: MeetingRow[], bodies: { id: string, name: string, manage: boolean }[] }

const { t } = useT()
const { dateTime } = useDates()
const { data, status, error, refresh } = await useAPI<Listing>('/api/governance/meetings', { key: 'governance:meetings' })
const creating = ref(false)
const showPast = ref(false)
const isPast = (m: MeetingRow) => m.state === 'cancelled' || (m.past && m.state === 'minutes_approved')
const coming = computed(() => (data.value?.meetings ?? []).filter(m => !isPast(m)))
const past = computed(() => (data.value?.meetings ?? []).filter(isPast))
const managed = computed(() => (data.value?.bodies ?? []).filter(b => b.manage))
const line = (m: MeetingRow) => [dateTime(m.startsAt), m.bodyName, m.kind === 'ordinary' ? null : t(`governance.meeting-kinds.${m.kind}`)].filter(Boolean).join(' · ')
const to = (m: MeetingRow) => `/console/governance/meetings/${encodeURIComponent(m.id)}`
const opened = (id: string) => navigateTo(`/console/governance/meetings/${encodeURIComponent(id)}`)
</script>

<template>
  <PageFrame :title="t('governance.navigation.meetings.label')">
    <template #primary>
      <UButton
        v-if="managed.length"
        icon="i-lucide-plus"
        :label="t('governance.meetings.new')"
        @click="creating = true"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.meetings.length"
        icon="i-lucide-calendar-days"
        :title="t('governance.meetings.none.title')"
        :description="t('governance.meetings.none.description')"
      />
      <div
        v-else
        class="space-y-4"
      >
        <RecordList
          v-if="coming.length"
          :label="t('governance.meetings.coming')"
        >
          <GovernanceMeetingRow
            v-for="m in coming"
            :key="m.id"
            :meeting="m"
            :to="to(m)"
            :description="line(m)"
          />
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
          <GovernanceMeetingRow
            v-for="m in past"
            :key="m.id"
            :meeting="m"
            :to="to(m)"
            :description="line(m)"
            muted
          />
        </RecordList>
      </div>
    </DataBoundary>
    <GovernanceMeetingDialog
      v-model:open="creating"
      :bodies="managed"
      @saved="opened"
    />
  </PageFrame>
</template>
