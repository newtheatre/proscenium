<!-- Schedules (REP-14 to REP-16): every schedule for a manager, a person's own otherwise, with its
     cadence in words, who it goes to, its owner, its state and why it paused, and when it next sends. -->
<script setup lang="ts">
import type { ScheduleListed, SchedulesAnswer } from '../../../../../shared/schedules'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { $api } = useNuxtApp()
const { dateTime } = useDates()
const { words } = useReportWords()
const { cadence, badge } = useScheduleWords()
const { confirm } = useConfirm()
const { toRefusal } = useRefusal()
const toast = useToast()
const { offer } = useUndo()
const { data, status, error, refresh } = await useAPI<SchedulesAnswer>('/api/reports/schedules', { key: 'reports:schedules' })

const editing = ref<ScheduleListed | null>(null)
const dialogOpen = computed({ get: () => !!editing.value, set: (v) => { if (!v) editing.value = null } })
const running = computed(() => (data.value?.schedules ?? []).filter(s => s.state !== 'ended'))
const ended = computed(() => (data.value?.schedules ?? []).filter(s => s.state === 'ended'))
const showEnded = ref(false)

const describe = (s: ScheduleListed) => [
  cadence(s),
  t('reports.schedules.to', { names: s.recipients.map(r => r.name).join(', ') }),
  s.owner.me ? null : t('reports.schedules.owned-by', { name: s.owner.name }),
  s.nextDueAt ? t('reports.schedules.next', { when: dateTime(s.nextDueAt) }) : null,
].filter(Boolean).join(' · ')

async function act(s: ScheduleListed, action: 'pause' | 'resume' | 'take-over' | 'end') {
  if (action === 'end' && !(await confirm({ verb: t('reports.schedules.end'), thing: t('reports.schedules.the-schedule', { name: words(s.report.name) }), consequence: t('reports.schedules.end-consequence') }))) return
  try {
    await $api(`/api/reports/schedules/${s.id}`, { method: 'PATCH', body: { action } })
    await refresh()
    // Pausing and resuming undo each other; taking over and ending do not come back.
    const back = action === 'pause' ? 'resume' : action === 'resume' ? 'pause' : null
    offer(t(`reports.schedules.done.${action}`, { name: words(s.report.name) }), back
      ? async () => {
        await $api(`/api/reports/schedules/${s.id}`, { method: 'PATCH', body: { action: back } })
        await refresh()
      }
      : undefined)
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error', icon: 'i-lucide-circle-alert' })
  }
}
const rowActions = (s: ScheduleListed) => [
  { label: t('reports.schedules.change'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = s } },
  s.state === 'active'
    ? { label: t('reports.schedules.pause'), icon: 'i-lucide-pause', onSelect: () => act(s, 'pause') }
    : { label: t('reports.schedules.resume'), icon: 'i-lucide-play', onSelect: () => act(s, 'resume') },
  ...(data.value?.mayManageAll && !s.owner.me ? [{ label: t('reports.schedules.take-over'), icon: 'i-lucide-user-round-check', onSelect: () => act(s, 'take-over') }] : []),
  { label: t('reports.schedules.end'), icon: 'i-lucide-square', onSelect: () => act(s, 'end') },
]
</script>

<template>
  <PageFrame
    :title="t('reports.navigation.schedules.label')"
    :description="t('reports.schedules.description')"
    :trail="[{ label: t('reports.title'), to: '/console/reports' }]"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.schedules.length"
        :title="t('reports.schedules.empty')"
        :description="t('reports.schedules.empty-description')"
        icon="i-lucide-calendar-clock"
        :action="{ label: t('reports.navigation.reports.label'), to: '/console/reports' }"
      />
      <div
        v-else
        class="space-y-4"
      >
        <RecordList
          v-if="running.length"
          :label="t('reports.navigation.schedules.label')"
        >
          <RecordListItem
            v-for="s in running"
            :key="s.id"
            :to="`/console/reports/${s.report.id}${s.scope ? `?scope=${s.scope}` : ''}`"
            icon="i-lucide-calendar-clock"
            :name="words(s.report.name)"
            :description="describe(s)"
          >
            <StatusBadge v-bind="badge(s)" />
            <template
              v-if="s.mayManage"
              #trailing
            >
              <RowActions
                :label="t('reports.schedules.actions', { name: words(s.report.name) })"
                :items="rowActions(s)"
              />
            </template>
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          v-if="ended.length"
          v-model:open="showEnded"
          :label="t('reports.schedules.ended')"
          :count="ended.length"
        >
          <RecordList :label="t('reports.schedules.ended')">
            <RecordListItem
              v-for="s in ended"
              :key="s.id"
              icon="i-lucide-calendar-x"
              :name="words(s.report.name)"
              :description="cadence(s)"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <ReportScheduleDialog
      v-model:open="dialogOpen"
      :schedule="editing"
    />
  </PageFrame>
</template>
