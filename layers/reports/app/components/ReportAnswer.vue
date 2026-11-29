<!-- A report's figures for its question, read live: headline totals first, then a chart where one
     helps, then the table. A figure the reader may not see is counted, never nought. -->
<script setup lang="ts">
import type { ReportColumn, ReportView } from '../../shared/reports'
import { cellKey } from '../../shared/table'

const props = defineProps<{ view: ReportView, by?: string, question: string }>()
const { t } = useT()
const { keyName } = useReportWords()
const { table, status, error, refresh } = useReportFigures(computed(() => props.view), computed(() => props.by))
const { text } = useFigureText()

const filterChip = computed(() => {
  const f = props.view.filter
  return f ? `${keyName(f.key, props.view.keyLabels)}: ${f.values.map(v => f.labels[v] ?? v).join(', ')}` : null
})
const label = (c: ReportColumn) => c.kind === 'formula' ? c.label : t(c.label)
const shown = computed(() => (table.value?.columns ?? []).map((c, i) => ({ c, i })).filter(({ c }) => c.shown))
const facts = computed(() => shown.value.map(({ c, i }) => ({ label: label(c), value: text(c.unit, table.value!.totals[cellKey(i, null)]).text })))
const gone = computed(() => props.view.columns.filter(c => c.kind === 'figure' && c.gone).length)
const hidden = computed(() => Math.max(0, (table.value?.hidden ?? 0) - gone.value))

// One chart, of the first column that counts something, where it helps: over time, or a few rows.
const charted = computed(() => shown.value.find(({ c }) => c.unit === 'count') ?? shown.value[0])
const chartRows = computed(() => {
  const rows = table.value?.rows ?? []
  const col = charted.value
  if (!col || !props.by || props.view.acrossBy || rows.length < 2 || (rows.length > 20 && props.by !== 'day' && props.by !== 'month')) return [] // not-policy: rule from the screens tab, at most 20 bars
  return rows.map((r) => {
    const cell = r.cells[cellKey(col.i, null)]
    return { name: r.label, value: cell?.state === 'ok' ? cell.amounts.reduce((s, a) => s + a.value, 0) : 0 }
  })
})
const chartSummary = computed(() => {
  const most = [...chartRows.value].sort((a, b) => b.value - a.value)[0]
  return most && charted.value ? t('reports.chart-summary', { figure: label(charted.value.c).toLowerCase(), most: most.name }) : ''
})
</script>

<template>
  <DataBoundary
    :data="table"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: laid }">
      <div class="space-y-8">
        <div class="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>{{ question }}</span>
          <UBadge
            v-if="filterChip"
            :label="filterChip"
            icon="i-lucide-filter"
            color="neutral"
            variant="outline"
          />
        </div>
        <FactStrip
          :facts="facts"
          framed
        />
        <ChartFigure
          v-if="chartRows.length && charted"
          :title="label(charted.c)"
          :summary="chartSummary"
          :data="chartRows"
          index="name"
          :categories="[{ key: 'value', label: label(charted.c) }]"
        />
        <ReportTable
          v-if="by && laid.rows.length"
          :table="laid"
          :by-label="keyName(by, view.keyLabels)"
          :caption="question"
        />
        <p
          v-else-if="by"
          class="text-sm text-muted"
        >
          {{ t('reports.nothing') }}
        </p>
        <p
          v-if="hidden > 0"
          class="text-sm text-muted"
        >
          {{ t('reports.hidden', { count: hidden }) }}
        </p>
        <p
          v-if="gone"
          class="text-sm text-muted"
        >
          {{ t('reports.gone', { count: gone }) }}
        </p>
      </div>
    </template>
  </DataBoundary>
</template>
