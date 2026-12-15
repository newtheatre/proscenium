<!-- Election overview (screen 14): the timetable with what happens next, the act the state calls for,
     and tabs for contests, officials, nominations, the register, the count, results and the log. -->
<script setup lang="ts">
import type { ElectionConsole } from '../../../../../shared/views'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { range } = useDates()
const route = useRoute()
const { confirm } = useConfirm()
const toast = useToast()
const { electionStatus } = useElectionWords()
const { send, refusal } = useElectionsAct()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<ElectionConsole>(() => `/api/elections/${encodeURIComponent(id.value)}`, { key: `elections:election:${id.value}` })
const cancelling = ref(false)
const extending = ref(false)
const trail = [{ label: t('elections.navigation.elections.label'), to: '/console/elections' }]
const e = computed(() => data.value?.election)
const AFTER_CLOSE = ['closed', 'declared', 'final']
const counted = computed(() => !!e.value && AFTER_CLOSE.includes(e.value.state) && (!!data.value?.mayRun || data.value?.turnout !== null))
const tabs = computed(() => [
  { id: 'contests', label: t('elections.overview.tabs.contests') },
  { id: 'officials', label: t('elections.overview.tabs.officials') },
  ...(data.value?.contests.some(c => c.kind === 'seats') && e.value?.state !== 'draft' ? [{ id: 'nominations', label: t('elections.overview.tabs.nominations') }] : []),
  ...(e.value && e.value.state !== 'draft' && data.value?.turnout !== null ? [{ id: 'register', label: t('elections.overview.tabs.register') }] : []),
  ...(counted.value ? [{ id: 'count', label: t('elections.overview.tabs.count') }] : []),
  ...(e.value?.state === 'declared' || e.value?.state === 'final' ? [{ id: 'results', label: t('elections.overview.tabs.results') }] : []),
  { id: 'log', label: t('elections.overview.tabs.log') },
])
const primary = computed(() => e.value?.state === 'draft' && data.value?.mayRun ? { label: t('elections.overview.publish'), icon: 'i-lucide-megaphone' } : undefined)
const actions = computed(() => {
  const d = data.value
  if (!d) return []
  const s = d.election.state
  const atMeeting = d.mayCheckIn && (s === 'voting' || (s === 'closed' && d.election.paperEntryDoneAt === null))
  const desk = atMeeting ? [[{ label: t('elections.overview.desk'), icon: 'i-lucide-tablet', to: `/live/elections/${encodeURIComponent(d.election.id)}` }]] : []
  const extend = d.mayRun && s === 'voting' && d.election.meetingAt === null
  return [
    ...desk,
    ...(extend ? [[{ label: t('elections.overview.extend'), icon: 'i-lucide-clock-plus', onSelect: () => { extending.value = true } }]] : []),
    ...(d.mayManage && (s === 'draft' || s === 'scheduled') ? [[{ label: t('elections.overview.edit'), icon: 'i-lucide-pencil', to: `/console/elections/${encodeURIComponent(d.election.id)}/edit` }]] : []),
    ...(d.mayManage && s !== 'final' && s !== 'cancelled' ? [[{ label: t('elections.overview.cancel'), icon: 'i-lucide-circle-x', color: 'error' as const, onSelect: () => { cancelling.value = true } }]] : []),
  ]
})
const summary = computed(() => {
  const d = data.value
  if (!d) return []
  const { election: el, turnout } = d
  return [
    { label: t('elections.overview.voting'), value: range(el.votingOpensAt, el.votingClosesAt, 'dateTime') },
    { label: t('elections.overview.contests'), value: String(d.contests.filter(c => c.withdrawnAt === null).length) },
    { label: t('elections.overview.quorum'), value: el.quorumKind === 'none' ? t('elections.quorum-kinds.none') : el.quorumKind === 'count' ? t('elections.overview.quorum-count', { count: el.quorumValue ?? 0 }) : t('elections.overview.quorum-share', { share: (el.quorumValue ?? 0) / 100 }) },
    ...(turnout ? [{ label: t(turnout.at === 'now' ? 'elections.overview.turnout-now' : 'elections.overview.turnout'), value: turnout.entitled ? t('elections.list.turnout-of', { voted: turnout.voted, entitled: turnout.entitled }) : String(turnout.voted) }] : []),
  ]
})

async function publish() {
  const el = e.value!
  if (!await confirm({ verb: t('elections.overview.publish'), thing: el.title, consequence: t('elections.overview.publish-consequence'), tone: 'primary' })) return
  if (!await send(`/api/elections/${encodeURIComponent(el.id)}/publish`)) {
    toast.add({ title: refusal.value!.reason, description: refusal.value!.remedy, color: 'error' })
    return
  }
  toast.add({ title: t('elections.overview.published'), color: 'success' })
  await refresh()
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
        :title="d.election.title"
        :status="electionStatus(d.election.state)"
        :primary="primary"
        :actions="actions"
        :summary="summary"
        record-type="elections.election"
        :record-id="d.election.id"
        :tabs="tabs"
        :trail="trail"
        aside-below
        @primary="publish"
      >
        <template #aside>
          <SidePanel :title="t('elections.timetable.title')">
            <ElectionsTimetable :election="d.election" />
          </SidePanel>
        </template>
        <template #tab-contests>
          <ElectionsContestsTab
            :detail="d"
            @changed="refresh()"
          />
        </template>
        <template #tab-officials>
          <ElectionsOfficialsTab
            :detail="d"
            @changed="refresh()"
          />
        </template>
        <template #tab-nominations>
          <ElectionsNominationsTab :detail="d" />
        </template>
        <template #tab-register>
          <ElectionsRegisterTab
            :detail="d"
            @changed="refresh()"
          />
        </template>
        <template #tab-count>
          <ElectionsCountTab
            :detail="d"
            @changed="refresh()"
          />
        </template>
        <template #tab-results>
          <ElectionsResultsTab
            :election-id="d.election.id"
            :may-run="d.mayRun"
          />
        </template>
        <template #tab-log>
          <ElectionsLogTab
            :election-id="d.election.id"
            :contests="d.contests"
          />
        </template>
      </PageRecord>
      <ElectionsCancelDialog
        v-model:open="cancelling"
        :election="d.election"
        @cancelled="refresh()"
      />
      <ElectionsExtendDialog
        v-model:open="extending"
        :election="d.election"
        @extended="refresh()"
      />
    </template>
  </DataBoundary>
</template>
