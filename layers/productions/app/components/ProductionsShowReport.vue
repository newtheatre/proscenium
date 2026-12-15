<!-- A performance's show report (S6, S18; PD-28, PD-31, PD-32): the figures, the times, the summary and
     the notes; Submit refused inline with what is missing; once submitted, fixed but for addenda. -->
<script setup lang="ts">
interface Fact { label: string, value: string | number }
const props = defineProps<{ performanceId: string }>()
const { t } = useT()
const { dateTime } = useDates()
const { data, status, error, refresh, busy, send, submit, distribute } = await useShowReport(() => props.performanceId)
const summary = ref('')
const houseCount = ref<number | null>(null)
watch(() => data.value?.report?.summary, (v) => { summary.value = v ?? '' }, { immediate: true })
const submitted = computed(() => data.value?.report?.state === 'submitted')
const missing = computed(() => (data.value?.missing ?? []).map(m => t(`productions.report.missing.${m}`)).join('; '))
const facts = computed<Fact[]>(() => {
  const v = data.value
  if (!v) return []
  const snap = v.report?.snapshot
  const all: (Fact | null)[] = [
    { label: t('productions.report.performance'), value: dateTime(v.performance.startsAt) },
    { label: t('productions.report.state'), value: t(`productions.report.states.${v.report?.state ?? 'none'}`) },
    v.houseCount != null ? { label: t('productions.report.house'), value: String(v.houseCount) } : null,
    ...(snap?.acts ?? []).map(a => ({ label: t('productions.report.act-length', { act: a.act }), value: t('productions.report.minutes', { count: a.minutes }) })),
  ]
  return all.filter((f): f is Fact => !!f)
})
// Submit stays pressable: pressed too soon, it says what is still to record (Matt's ruling on validity).
const tried = ref(false)
function trySubmit() {
  tried.value = true
  if (!missing.value) void submit(houseCount.value)
}
const saveSummary = () => send('', 'PATCH', { summary: summary.value.trim() || null }, t('productions.report.summary-saved'))
const relay = (path: string, method: 'POST' | 'PATCH' | 'DELETE', body: object, message?: string) => send(path, method, body, message)
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <div
      v-if="data"
      class="space-y-6"
    >
      <FactStrip :facts="facts" />
      <UAlert
        v-if="data.performance.state === 'cancelled'"
        color="neutral"
        variant="subtle"
        :title="t('productions.report.cancelled')"
      />
      <PageSection :title="t('productions.report.timings-title')">
        <ProductionsReportTimings
          :view="data"
          :busy="busy"
          @send="relay"
        />
      </PageSection>
      <PageSection :title="t('productions.report.summary')">
        <p
          v-if="submitted || !data.can.write"
          class="text-sm whitespace-pre-line"
        >
          {{ data.report?.summary || t('productions.report.no-summary') }}
        </p>
        <div
          v-else
          class="space-y-2"
        >
          <UTextarea
            v-model="summary"
            :rows="4"
            maxlength="2000"
            :aria-label="t('productions.report.summary')"
          />
          <UButton
            variant="outline"
            :label="t('productions.report.save-summary')"
            :loading="busy"
            @click="saveSummary"
          />
        </div>
      </PageSection>
      <PageSection :title="t('productions.report.notes-title')">
        <ProductionsReportNotes
          :view="data"
          @send="relay"
        />
      </PageSection>
      <PageSection
        v-if="data.can.submit && data.report"
        :title="t('productions.report.submit-title')"
      >
        <div class="space-y-3">
          <p
            v-if="tried && missing"
            class="text-sm text-error"
            role="alert"
          >
            {{ t('productions.report.still-to-record', { list: missing }) }}
          </p>
          <UFormField
            v-if="data.houseCount == null"
            name="houseCount"
            :label="t('productions.report.house-count')"
            :help="t('productions.report.house-count-help')"
          >
            <FieldNumber
              v-model="houseCount"
              :min="0"
            />
          </UFormField>
          <UButton
            :label="t('productions.report.submit')"
            :loading="busy"
            @click="trySubmit"
          />
        </div>
      </PageSection>
      <UButton
        v-if="submitted && !data.report?.distributedAt && data.can.write"
        variant="outline"
        icon="i-lucide-send"
        :label="t('productions.report.distribute')"
        :loading="busy"
        @click="distribute"
      />
    </div>
  </DataBoundary>
</template>
