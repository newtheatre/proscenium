<!-- Meeting (GV-23): when and where, its state, and tabs for the agenda, attendance, minutes and
     actions. The main action follows the state: Send agenda, then Mark as held, then Write minutes. -->
<script setup lang="ts">
import type { ActionRow, MeetingDetail, MeetingItem } from '../../../../../shared/governance'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { dateTime, time } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<MeetingDetail>(() => `/api/governance/meetings/${encodeURIComponent(id.value)}`, { key: `governance:meeting:${id.value}` })
const meeting = useMeeting(() => id.value, refresh)
const closing = useMeetingActions(refresh)
const editing = ref(false)
const cancelling = ref(false)
const late = ref(false)
const item = ref<MeetingItem | null>(null)
const itemOpen = ref(false)
const action = ref<ActionRow | null>(null)
const actionOpen = ref(false)
const m = computed(() => data.value?.meeting)
const manage = computed(() => !!data.value?.access.manage)
const changeable = computed(() => m.value?.state === 'draft' || m.value?.state === 'agenda_sent')
const trail = [{ label: t('governance.navigation.meetings.label'), to: '/console/governance/meetings' }]
const tabs = computed(() => [
  { id: 'agenda', label: t('governance.meeting-record.tab.agenda') },
  ...manage.value ? [{ id: 'attendance', label: t('governance.meeting-record.tab.attendance') }] : [],
  ...manage.value || data.value?.access.member ? [{ id: 'minutes', label: t('governance.meeting-record.tab.minutes') }, { id: 'actions', label: t('governance.meeting-record.tab.actions') }] : [],
])
const recordStatus = computed(() => m.value ? { tone: MEETING_TONES[m.value.state], label: t(`governance.meeting-states.${m.value.state}`) } : undefined)

function managerPrimary(d: MeetingDetail) {
  const s = d.meeting.state
  if (s === 'draft') return { label: t('governance.meeting-record.send-agenda'), icon: 'i-lucide-send' }
  if (s === 'agenda_sent' && d.meeting.started) return { label: t('governance.meeting-record.mark-held'), icon: 'i-lucide-gavel' }
  if (s === 'held' && d.meeting.minutesDocumentId) return { label: t('governance.meeting-record.write-minutes'), icon: 'i-lucide-file-pen' }
  return undefined
}
// M4: the reader's own apologies, while the agenda is out and the meeting has not started.
function memberPrimary(d: MeetingDetail) {
  if (d.meeting.state !== 'agenda_sent' || d.meeting.started) return undefined
  if (d.access.mine === 'expected') return { label: t('governance.meeting-record.send-apologies'), icon: 'i-lucide-calendar-x' }
  if (d.access.mine === 'apologies') return { label: t('governance.meeting-record.withdraw-apologies'), icon: 'i-lucide-calendar-check' }
  return undefined
}
// Online, the link is the main thing once nothing else is asked of the reader.
const join = computed(() => {
  const mt = m.value
  return mt?.onlineLink && !mt.past && mt.state !== 'cancelled' ? [[{ label: t('governance.meeting-record.join'), icon: 'i-lucide-video', to: mt.onlineLink, target: '_blank' }]] : []
})
const joinPrimary = computed(() => join.value.length ? { label: t('governance.meeting-record.join'), icon: 'i-lucide-video' } : undefined)
const primary = computed(() => data.value ? (manage.value ? managerPrimary(data.value) : undefined) ?? memberPrimary(data.value) ?? joinPrimary.value : undefined)
async function onPrimary() {
  const d = data.value
  if (!d) return
  if (primary.value === joinPrimary.value) return navigateTo(d.meeting.onlineLink!, { external: true, open: { target: '_blank' } })
  const s = d.meeting.state
  if (s === 'draft') {
    if (d.notice?.late) late.value = true
    else await meeting.sendAgenda(d.meeting.title)
  }
  else if (s === 'agenda_sent' && manage.value && d.meeting.started) {
    const held = await meeting.markHeld(d.meeting.title)
    if (held) await navigateTo(`/console/governance/documents/${encodeURIComponent(held.minutesDocumentId)}`)
  }
  else if (s === 'held') await navigateTo(`/console/governance/documents/${encodeURIComponent(d.meeting.minutesDocumentId!)}`)
  else await meeting.apologies(d.access.mine === 'expected')
}
async function sendLate(reason: string) {
  if (await meeting.sendAgenda(m.value!.title, reason)) late.value = false
}
async function cancel(reason: string) {
  if (await meeting.cancel(reason)) cancelling.value = false
}

const actions = computed(() => [
  ...primary.value === joinPrimary.value ? [] : join.value,
  ...manage.value && changeable.value
    ? [
        [{ label: t('governance.meeting-record.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = true } }],
        [{ label: t('governance.meeting-record.cancel'), icon: 'i-lucide-calendar-off', color: 'error' as const, onSelect: () => { cancelling.value = true } }],
      ]
    : [],
])
const summary = computed(() => {
  const d = data.value
  if (!d) return []
  const where = [d.meeting.where, d.meeting.onlineLink ? t('governance.meeting-record.online') : null].filter(Boolean).join(', ')
  return [
    { label: t('governance.meeting-record.when'), value: t('governance.meeting-record.when-value', { from: dateTime(d.meeting.startsAt), to: time(d.meeting.endsAt) }) },
    { label: t('governance.meeting-record.where'), value: where || t('governance.meeting-record.where-unset') },
    { label: t('governance.meeting-record.body'), value: d.meeting.bodyName },
    { label: t('governance.meeting-record.kind'), value: t(`governance.meeting-kinds.${d.meeting.kind}`) },
  ]
})
const editItem = (i: MeetingItem | null) => {
  item.value = i
  itemOpen.value = true
}
const editAction = (a: ActionRow | null) => {
  action.value = a
  actionOpen.value = true
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageRecord
        :title="d.meeting.title"
        :status="recordStatus"
        :primary="primary"
        :actions="actions"
        :summary="summary"
        record-type="governance.meeting"
        :record-id="d.meeting.id"
        :tabs="tabs"
        :trail="trail"
        @primary="onPrimary"
      >
        <template #tab-agenda>
          <div class="space-y-4">
            <RefusalNotice :refusal="meeting.refusal.value" />
            <GovernanceMeetingNotices :detail="d" />
            <GovernanceMeetingAgenda
              :items="d.items"
              :arising="d.arising.filter(a => a.meetingId !== d.meeting.id)"
              :editable="manage && changeable"
              @add="editItem(null)"
              @edit="editItem"
              @remove="meeting.removeItem"
              @move="(i, to) => meeting.move(d.items, i, to)"
            />
          </div>
        </template>
        <template #tab-attendance>
          <div class="space-y-4">
            <RefusalNotice :refusal="meeting.refusal.value" />
            <GovernanceMeetingAttendance
              :detail="d"
              :busy="meeting.busy.value"
              @mark="meeting.mark"
              @add="meeting.addAttendee"
            />
          </div>
        </template>
        <template #tab-minutes>
          <GovernanceMeetingMinutes
            :meeting="d.meeting"
            :manage="manage"
            :state="d.minutes"
            @signed="refresh()"
          />
        </template>
        <template #tab-actions>
          <PageSection :title="t('governance.meeting-record.tab.actions')">
            <template
              v-if="manage && d.meeting.state !== 'draft' && d.meeting.state !== 'cancelled'"
              #actions
            >
              <UButton
                color="neutral"
                variant="outline"
                icon="i-lucide-plus"
                :label="t('governance.action-form.new')"
                @click="editAction(null)"
              />
            </template>
            <RefusalNotice :refusal="meeting.refusal.value ?? closing.refusal.value" />
            <GovernanceActionList
              v-if="d.actions.length"
              :actions="d.actions"
              :label="t('governance.meeting-record.tab.actions')"
              flush
              :edit="manage"
              :close="manage"
              @edit="editAction"
              @close="closing.close"
            />
            <EmptyState
              v-else
              icon="i-lucide-square-check-big"
              :title="t('governance.meeting-record.no-actions')"
            />
          </PageSection>
        </template>
      </PageRecord>
      <GovernanceMeetingDialog
        v-model:open="editing"
        :bodies="[]"
        :meeting="d.meeting"
        @saved="refresh()"
      />
      <GovernanceReasonDialog
        v-model:open="cancelling"
        :title="t('governance.meeting-record.cancel')"
        :description="t('governance.meeting-record.cancel-description')"
        :label="t('governance.meeting-record.cancel-reason')"
        :submit="t('governance.meeting-record.cancel')"
        :busy="meeting.busy.value"
        :refusal="meeting.refusal.value"
        danger
        @done="cancel"
      />
      <GovernanceReasonDialog
        v-model:open="late"
        :title="t('governance.meeting-record.send-agenda')"
        :description="t('governance.meeting-record.late-description', { days: d.notice?.days ?? 0 })"
        :label="t('governance.meeting-record.late-reason')"
        :help="t('governance.meeting-record.late-reason-help')"
        :submit="t('governance.meeting-record.send-agenda')"
        :busy="meeting.busy.value"
        :refusal="meeting.refusal.value"
        @done="sendLate"
      />
      <GovernanceAgendaItemDialog
        v-model:open="itemOpen"
        :meeting-id="d.meeting.id"
        :body-id="d.meeting.bodyId"
        :item="item"
        @saved="refresh()"
      />
      <GovernanceActionDialog
        v-model:open="actionOpen"
        :body-id="d.meeting.bodyId"
        :meeting-id="d.meeting.id"
        :items="d.items"
        :action="action"
        @saved="refresh()"
      />
    </template>
  </DataBoundary>
</template>
