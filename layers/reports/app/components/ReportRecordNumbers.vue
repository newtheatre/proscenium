<!-- A record's Numbers tab (REP-18): a ready-made report scoped to the record, read live for its whole
     span, with a way into Reports to change the dates or the breakdown. -->
<script setup lang="ts">
import type { ReportView } from '../../shared/reports'

const props = defineProps<{ report: string, scope: string }>()
const { t } = useT()
const { keyName } = useReportWords()
const questionText = useQuestionText()
const scope = computed(() => props.scope)
const { data: view, status, error, refresh } = await useAPI<ReportView>(`/api/reports/definitions/${props.report}`, { query: { scope }, key: `reports:numbers:${props.report}:${props.scope}` })
const by = computed(() => view.value?.usualBy && view.value.breakdowns.includes(view.value.usualBy) ? view.value.usualBy : undefined)
// Without the report's module there is no such report, which is no fault of the page's.
const missing = computed(() => error.value?.statusCode === 404)
const question = computed(() => view.value ? questionText(view.value.scope.title, view.value.period, { by: by.value ? keyName(by.value, view.value.keyLabels) : undefined }) : '')
</script>

<template>
  <EmptyState
    v-if="missing"
    :title="t('reports.numbers.none')"
    :description="t('reports.numbers.none-description')"
    icon="i-lucide-chart-column"
  />
  <DataBoundary
    v-else
    :data="view"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: loaded }">
      <div class="space-y-4">
        <div class="flex justify-end">
          <UButton
            color="neutral"
            variant="outline"
            trailing-icon="i-lucide-arrow-right"
            :label="t('reports.numbers.open')"
            :to="{ path: `/console/reports/${report}`, query: { scope } }"
          />
        </div>
        <ReportAnswer
          :view="loaded"
          :by="by"
          :question="question"
        />
      </div>
    </template>
  </DataBoundary>
</template>
