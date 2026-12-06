<!-- One night report (Front of house specification, part 5, "Night report"): timings, figures by
     section, people by duty, checklists with exceptions, incidents by number, notes and addenda. While
     a draft it is "Sign off", which first asks who did not come; after, "Add addendum". The address
     names the performance. -->
<script setup lang="ts">
type Topic = 'audience' | 'building' | 'show' | 'staffing' | 'other'
interface Snapshot {
  timings: { kind: string, at: number }[]
  duties: { dutyId: string, duty: string, worked: number, noShows: number }[]
  checklists: { checklistId: string, name: string, state: string, exceptions: { item: string, reasonCode: string | null }[] }[]
  incidents: { id: string, reference: string, kind: string, severity: string }[]
  sections: { id: string, label: string, lines: { label: string, value: string | number, unit?: string }[] | null }[]
}
interface Report {
  id: string | null
  state: 'draft' | 'signed_off'
  signedOffBy: string | null
  signedOffAt: number | null
  report: Snapshot
  /** Each checklist problem's reason and note, keyed `checklistId:item`. */
  problems: Record<string, { reason: string | null, note: string | null }>
  unresolved: { people: { assignmentId: string, accountId: string, state: string, duty: string, arrived: boolean }[], openChecklists: string[], missingTimings: string[] } | null
  notes: { id: string, kind: 'note' | 'addendum', topic: Topic, body: string, authorId: string, at: number }[]
  names: Record<string, string>
  performance: { title: string, startsAt: number } | null
  can: { write: boolean, signOff: boolean }
}

const { t } = useT()
const { dateTime, time } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<Report>(() => `/api/front-of-house/performances/${encodeURIComponent(id.value)}/report`, { key: `front-of-house:report:${id.value}` })

const refusal = ref<Refusal | null>(null)
const dialog = ref<'note' | 'sign-off' | null>(null)
const base = computed(() => `/api/front-of-house/performances/${encodeURIComponent(id.value)}/report`)
function open(which: 'note' | 'sign-off') {
  refusal.value = null
  dialog.value = which
}

const primary = computed(() => {
  const d = data.value
  if (!d) return undefined
  if (d.state === 'draft' && d.can.signOff) return { label: t('front-of-house.report.sign-off'), icon: 'i-lucide-signature' }
  if (d.state === 'signed_off' && d.can.write) return { label: t('front-of-house.report.add-addendum'), icon: 'i-lucide-file-plus' }
  return undefined
})
// The first is the page's main act; adding a note is lesser even when it is the only one.
const pageActions = computed(() => {
  const d = data.value
  if (!d) return []
  return [
    ...(primary.value ? [{ ...primary.value, onSelect: () => open(d.state === 'draft' ? 'sign-off' : 'note') }] : []),
    ...(d.state === 'draft' && d.can.write ? [{ label: t('front-of-house.report.add-note'), icon: 'i-lucide-message-square-plus', lesser: true, onSelect: () => open('note') }] : []),
  ]
})
const summary = computed(() => {
  const d = data.value
  if (!d) return []
  return [
    ...(d.performance ? [{ label: t('front-of-house.report.performance'), value: dateTime(d.performance.startsAt) }] : []),
    ...(d.signedOffBy ? [{ label: t('front-of-house.report.signed-off-by'), value: d.names[d.signedOffBy] ?? '' }] : []),
    ...(d.signedOffAt ? [{ label: t('front-of-house.report.signed-off-at'), value: dateTime(d.signedOffAt) }] : []),
  ]
})
// Every timing: the four that bound the night always, the interval's two when it had one.
const timings = computed(() => {
  const d = data.value
  if (!d) return []
  const at = (kind: string) => d.report.timings.find(x => x.kind === kind)?.at
  const interval = at('interval_start') !== undefined || at('interval_end') !== undefined
  return (['house_open', 'curtain_up', 'interval_start', 'interval_end', 'curtain_down', 'house_clear'] as const)
    .filter(kind => interval || !kind.startsWith('interval'))
    .map(kind => ({ label: t(`front-of-house.timings.${kind}`), value: at(kind) !== undefined ? time(at(kind)!) : t('front-of-house.report.not-recorded') }))
})
function problem(checklistId: string, x: { item: string, reasonCode: string | null }): string {
  const found = data.value?.problems?.[`${checklistId}:${x.item}`]
  const reason = found?.reason ?? t('front-of-house.report.no-reason')
  return found?.note ? `${x.item}: ${reason} (${found.note})` : `${x.item}: ${reason}`
}
const figure = useFigureValue()
const trail = computed(() => [{ label: t('front-of-house.navigation.night-reports.label'), to: '/console/front-of-house/night-reports' }])
const title = computed(() => data.value?.performance ? t('front-of-house.report.title', { show: data.value.performance.title }) : t('front-of-house.navigation.night-reports.label'))
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageFrame
        :title="title"
        :trail="trail"
        long-title
      >
        <template #status>
          <StatusBadge
            :tone="d.state === 'signed_off' ? 'success' : 'warning'"
            :label="t(d.state === 'draft' ? 'core.states.draft' : 'front-of-house.report-states.signed_off')"
          />
        </template>
        <template
          v-if="pageActions.length"
          #primary
        >
          <PageActions :actions="pageActions" />
        </template>
        <div class="space-y-6">
          <RefusalNotice :refusal="refusal" />
          <FactStrip
            v-if="summary.length"
            :facts="summary"
          />
          <PageSection :title="t('front-of-house.report.timings')">
            <FactStrip :facts="timings" />
          </PageSection>
          <PageSection
            v-for="section in d.report.sections"
            :key="section.id"
            :title="figure.label(section.label)"
          >
            <FactStrip
              v-if="section.lines"
              :facts="section.lines.map(l => ({ label: figure.label(l.label), value: figure.value(l.value, l.unit) }))"
            />
            <p
              v-else
              class="text-muted"
            >
              {{ t('front-of-house.report.section-unavailable') }}
            </p>
          </PageSection>
          <PageSection :title="t('front-of-house.report.people')">
            <p
              v-if="!d.report.duties.length"
              class="text-muted"
            >
              {{ t('front-of-house.report.no-people') }}
            </p>
            <RecordList
              v-else
              :label="t('front-of-house.report.people')"
              flush
            >
              <RecordListItem
                v-for="duty in d.report.duties"
                :key="duty.dutyId"
                icon="i-lucide-users"
                :name="duty.duty"
                :description="t('front-of-house.report.duty-line', { worked: duty.worked, noShows: duty.noShows })"
              />
            </RecordList>
          </PageSection>
          <PageSection
            v-if="d.report.checklists.length"
            :title="t('front-of-house.report.checklists')"
          >
            <RecordList
              :label="t('front-of-house.report.checklists')"
              flush
            >
              <RecordListItem
                v-for="c in d.report.checklists"
                :key="c.checklistId"
                icon="i-lucide-list-checks"
                :name="c.name"
                :description="c.exceptions.map(x => problem(c.checklistId, x)).join(' · ')"
              >
                <StatusBadge
                  :tone="c.exceptions.length ? 'warning' : c.state === 'open' ? 'info' : 'success'"
                  :label="t(`front-of-house.run-states.${c.state}`)"
                />
              </RecordListItem>
            </RecordList>
          </PageSection>
          <PageSection
            v-if="d.report.incidents.length"
            :title="t('front-of-house.report.incidents')"
          >
            <RecordList
              :label="t('front-of-house.report.incidents')"
              flush
            >
              <RecordListItem
                v-for="i in d.report.incidents"
                :key="i.id"
                :to="`/console/front-of-house/incidents/${encodeURIComponent(i.id)}`"
                icon="i-lucide-shield-alert"
                :name="i.reference"
                :description="`${t(`front-of-house.incident-kinds.${i.kind}`)} · ${t(`front-of-house.severities.${i.severity}`)}`"
              />
            </RecordList>
          </PageSection>
          <PageSection :title="t('front-of-house.report.notes')">
            <p
              v-if="!d.notes.length"
              class="text-muted"
            >
              {{ t('front-of-house.report.no-notes') }}
            </p>
            <RecordList
              v-else
              :label="t('front-of-house.report.notes')"
              flush
            >
              <RecordListItem
                v-for="n in d.notes"
                :key="n.id"
                :icon="n.kind === 'addendum' ? 'i-lucide-file-plus' : 'i-lucide-message-square'"
                :name="`${t(`front-of-house.report.topic.${n.topic}`)}${n.kind === 'addendum' ? ` (${t('front-of-house.report.addendum')})` : ''}`"
                :description="`${d.names[n.authorId] ?? ''} · ${dateTime(n.at)}`"
              >
                <template #below>
                  <p class="whitespace-pre-line text-sm">
                    {{ n.body }}
                  </p>
                </template>
              </RecordListItem>
            </RecordList>
          </PageSection>
        </div>
      </PageFrame>

      <FrontOfHouseReportDialog
        v-model:dialog="dialog"
        v-model:refusal="refusal"
        :report="d"
        :base="base"
        :refresh="refresh"
      />
    </template>
  </DataBoundary>
</template>
