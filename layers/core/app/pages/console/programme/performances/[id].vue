<script setup lang="ts">
// One performance as a record page (UI-12) and the night's hub (UI-48): when and where it is, its line-up
// and credits (C-61), Reports for other modules' sections, then the tabs they add on core.performance.
// Changing the date stays on its production's Dates tab, where runs, clashes and the confirmation live.
type State = 'draft' | 'scheduled' | 'cancelled' | 'completed'
interface Performance {
  id: string
  productionId: string
  productionTitle: string
  creditsPublic: boolean
  venueName: string
  spaceName: string
  startsAt: number
  endsAt: number
  doorsAt: number | null
  shape: 'timed' | 'drop-in'
  state: State
  label: string | null
  intervalCount: number | null
  houseCapacity: number | null
  cancelNote: string | null
}

const { t } = useT()
const route = useRoute()
const dates = useDates()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<Performance>(() => `/api/core/performances/${id.value}`, { key: `core:performance:${id.value}` })
const performance = computed(() => data.value)

const TONES = { draft: 'neutral', scheduled: 'success', cancelled: 'danger', completed: 'neutral' } as const
const productionTo = computed(() => `/console/programme/productions/${performance.value?.productionId ?? ''}`)
const where = (p: Performance) => (p.spaceName === p.venueName ? p.venueName : `${p.spaceName}, ${p.venueName}`)
// A drop-in has opening hours rather than a start and doors (DI5).
const when = (p: Performance) => (p.shape === 'drop-in'
  ? t('core.performance.open-hours', { day: dates.dayNamed(p.startsAt), from: dates.time(p.startsAt), to: dates.time(p.endsAt) })
  : dates.dateTime(p.startsAt))
const summary = computed(() => {
  const p = performance.value
  if (!p) return []
  return [
    { label: t('core.performance.facts.when'), value: when(p) },
    ...(p.shape === 'timed' ? [{ label: t('core.performance.facts.doors'), value: p.doorsAt ? dates.time(p.doorsAt) : t('core.performance.facts.no-doors') }] : []),
    { label: t('core.performance.facts.where'), value: where(p) },
    { label: t('core.performance.facts.production'), value: p.productionTitle, to: productionTo.value },
    { label: t('core.performance.facts.capacity'), value: p.houseCapacity === null ? t('core.performance.facts.no-capacity') : String(p.houseCapacity) },
  ]
})
const tabs = computed(() => (['overview', 'line-up', 'reports'] as const).map(tab => ({ id: tab, label: t(`core.performance.tabs.${tab}`), sectionsOnly: tab === 'reports' })))
const primary = computed(() => ({ label: t('core.performance.change-on-dates'), to: `${productionTo.value}?tab=dates`, icon: 'i-lucide-calendar' }))
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="performance"
      :title="t('core.performance.title', { production: performance.productionTitle, when: dates.dateTime(performance.startsAt) })"
      :status="{ label: t(`core.states.${performance.state}`), tone: TONES[performance.state] }"
      :primary="primary"
      :summary="summary"
      record-type="core.performance"
      :record-id="performance.id"
      :tabs="tabs"
      :trail="[{ label: t('core.productions.title'), to: '/console/programme/productions' }, { label: performance.productionTitle, to: productionTo }]"
    >
      <template #tab-overview>
        <PageSection :title="t('core.performance.tabs.overview')">
          <dl class="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
            <dt class="text-muted">
              {{ t('core.performance.facts.when') }}
            </dt>
            <dd>{{ when(performance) }}</dd>
            <template v-if="performance.shape === 'timed'">
              <dt class="text-muted">
                {{ t('core.performance.facts.ends') }}
              </dt>
              <dd>{{ dates.time(performance.endsAt) }}</dd>
              <dt class="text-muted">
                {{ t('core.performance.facts.intervals') }}
              </dt>
              <dd>{{ performance.intervalCount ?? t('core.performance.facts.usual') }}</dd>
            </template>
            <dt class="text-muted">
              {{ t('core.performance.facts.where') }}
            </dt>
            <dd>{{ where(performance) }}</dd>
            <template v-if="performance.label">
              <dt class="text-muted">
                {{ t('core.performance.facts.label') }}
              </dt>
              <dd>{{ performance.label }}</dd>
            </template>
            <template v-if="performance.state === 'cancelled' && performance.cancelNote">
              <dt class="text-muted">
                {{ t('core.performance.facts.cancelled') }}
              </dt>
              <dd>{{ performance.cancelNote }}</dd>
            </template>
          </dl>
        </PageSection>
      </template>
      <template #tab-line-up>
        <PerformanceLineUp
          :production-id="performance.productionId"
          :credits-public="performance.creditsPublic"
          :performance="performance"
        />
      </template>
    </PageRecord>
  </DataBoundary>
</template>
