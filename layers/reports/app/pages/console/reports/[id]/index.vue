<!-- A report, ready-made (REP-04) or saved (REP-12): choose the record, the dates and the breakdown,
     and its figures are read live (ReportAnswer), pivoted across the top where the report says so. -->
<script setup lang="ts">
import type { PeriodRule, ReportView } from '../../../../../shared/reports'

definePageMeta({ layout: 'console' })

const { t } = useT()
const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id))
const query = computed(() => Object.fromEntries(['scope', 'period', 'from', 'to'].map(k => [k, route.query[k]]).filter(([, v]) => typeof v === 'string' && v)))
const { data: view, status, error, refresh } = await useAPI<ReportView>(() => `/api/reports/definitions/${id.value}`, { query, key: `reports:definition:${id.value}` })
const { words, keyName } = useReportWords()

const set = (changes: Record<string, string | undefined>) => router.replace({ query: { ...route.query, ...changes } })
const scopeId = computed({
  get: () => view.value?.scope.id ?? null,
  set: value => set({ scope: value ? `${view.value!.scopeKind}:${value}` : undefined }),
})
const period = computed<PeriodRule>({
  get: () => view.value?.period.rule ?? 'scope',
  set: rule => set({ period: rule, ...(rule === 'chosen' ? { from: view.value?.period.from, to: view.value?.period.to } : { from: undefined, to: undefined }) }),
})
const dates = computed({
  get: () => ({ start: view.value?.period.from ?? '', end: view.value?.period.to ?? '' }),
  set: ({ start, end }) => { if (start && end) set({ from: start, to: end }) },
})
const chosenBy = computed<string>({
  get: () => {
    const asked = route.query.by as string | undefined
    if (asked === 'none' || (asked && view.value?.breakdowns.includes(asked))) return asked
    const usual = view.value?.usualBy
    return usual && view.value?.breakdowns.includes(usual) ? usual : 'none'
  },
  set: value => set({ by: value }),
})
const by = computed(() => chosenBy.value === 'none' ? undefined : chosenBy.value)

const people = computed(() => view.value?.kind === 'people')
const ready = computed(() => !!view.value && (view.value.scopeKind === 'none' || !!view.value.scope.id))
const { keep, download } = useReportCopy(view, by)
const { archive } = useReportArchive()
const scheduling = ref(false)
// On a phone the figures come first: the choices fold behind one button once the report can answer.
const adjusting = ref(false)
const pinning = ref(false)
const scheduled = computed(() => view.value ? { id: view.value.id, scope: view.value.scope.id ? `${view.value.scope.kind}:${view.value.scope.id}` : null, scoped: view.value.scopeKind !== 'none' } : undefined)
// Three things a reader does most sit as buttons (keep, download, schedule); the rest wait in the
// page's menu, so the report's name keeps its room in the bar.
const copyActions = (v: ReportView) => ready.value || (people.value && (v.scopeKind === 'none' || v.scope.id))
  ? [
      { label: t('reports.copy.keep'), icon: 'i-lucide-copy-plus', onSelect: keep },
      ...(!people.value || v.mayExport ? [{ label: t('reports.copy.download'), icon: 'i-lucide-download', lesser: true, onSelect: download }] : []),
    ]
  : []
const actions = computed(() => {
  const v = view.value
  if (!v) return []
  return [
    ...copyActions(v),
    ...(ready.value && !people.value ? [{ label: t('reports.schedules.schedule'), icon: 'i-lucide-calendar-clock', lesser: true, onSelect: () => { scheduling.value = true } }] : []),
  ]
})
const menu = computed(() => {
  const v = view.value
  if (!v) return []
  const item = (a: { label: string, icon?: string, to?: string, onSelect?: () => unknown }) => ({ label: a.label, icon: a.icon, to: a.to, onSelect: a.onSelect ? () => { void a.onSelect!() } : undefined })
  return [
    [
      ...(v.saved?.editable ? [{ label: t('reports.edit'), icon: 'i-lucide-pencil', to: `/console/reports/${v.id}/edit` }] : []),
      ...(v.source === 'ready-made' && v.mayCreate ? [{ label: t('reports.save-copy'), icon: 'i-lucide-save', to: `/console/reports/new?from=${v.id}` }] : []),
      ...(v.mayPin && !v.saved?.archived ? [{ label: t('reports.pins.pin'), icon: 'i-lucide-pin', onSelect: () => { pinning.value = true } }] : []),
    ],
    ready.value && !people.value ? printActions.value.map(item) : [],
    v.saved?.editable && !v.saved.archived ? [{ label: t('reports.archive'), icon: 'i-lucide-archive', onSelect: () => archive(v.id, words(v.name), () => navigateTo('/console/reports')) }] : [],
  ].filter(group => group.length)
})
const title = computed(() => view.value ? words(view.value.name) : t('reports.title'))
// REP-27: an A4 page for a meeting, headed with the theatre, the report, its question and when it was printed.
const { printedAt, actions: printActions } = usePrint(title)
const questionText = useQuestionText()
const question = computed(() => {
  const v = view.value
  return v ? questionText(v.scope.title, v.period, { by: by.value ? keyName(by.value, v.keyLabels) : undefined, across: v.acrossBy ? keyName(v.acrossBy, v.keyLabels) : undefined }) : ''
})
</script>

<template>
  <PageFrame
    :title="title"
    :description="view ? words(view.description) || undefined : undefined"
    :trail="[{ label: t('reports.title'), to: '/console/reports' }]"
  >
    <template
      v-if="view?.saved?.archived"
      #status
    >
      <UBadge
        :label="t('reports.archived')"
        color="neutral"
        variant="subtle"
      />
    </template>
    <template
      v-if="actions.length || menu.length"
      #primary
    >
      <PageActions
        :actions="actions"
        :menu="menu"
        class="print:hidden"
      />
    </template>
    <DataBoundary
      :data="view"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: loaded }">
        <PrintSheet
          :title="title"
          :subtitle="question"
          :printed-at="printedAt"
          class="space-y-8 print:space-y-4"
        >
          <UButton
            v-if="ready && !adjusting"
            color="neutral"
            variant="outline"
            icon="i-lucide-sliders-horizontal"
            :label="t('reports.change-question')"
            class="sm:hidden print:hidden"
            @click="adjusting = true"
          />
          <ReportControls
            v-model:scope-id="scopeId"
            v-model:period="period"
            v-model:dates="dates"
            v-model:by="chosenBy"
            :view="loaded"
            class="print:hidden"
            :class="ready && !adjusting ? 'max-sm:hidden' : undefined"
          />
          <template v-if="loaded.kind === 'people'">
            <UAlert
              icon="i-lucide-eye"
              color="warning"
              variant="subtle"
              :title="t('reports.people.banner')"
            />
            <EmptyState
              v-if="loaded.scopeKind !== 'none' && !loaded.scope.id"
              :title="t(`reports.choose.${loaded.scopeKind}`)"
              :description="t('reports.choose-description')"
              icon="i-lucide-mouse-pointer-click"
            />
            <ReportPeople
              v-else
              :view="loaded"
              :by="by"
              :question="question"
            />
          </template>
          <EmptyState
            v-else-if="!ready"
            :title="t(`reports.choose.${loaded.scopeKind}`)"
            :description="t('reports.choose-description')"
            icon="i-lucide-mouse-pointer-click"
          />
          <ReportAnswer
            v-else
            :view="loaded"
            :by="by"
            :question="question"
          />
        </PrintSheet>
      </template>
    </DataBoundary>
    <ReportScheduleDialog
      v-if="scheduled && !people"
      v-model:open="scheduling"
      :report="scheduled"
    />
    <ReportPinDialog
      v-if="view?.mayPin"
      v-model:open="pinning"
      :report="view.id"
    />
  </PageFrame>
</template>
