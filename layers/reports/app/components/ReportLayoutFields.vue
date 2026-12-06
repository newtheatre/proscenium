<!-- How a report is laid out (REP-42, REP-43): its breakdown down the side, a pivot across the top,
     one filter with its values, and a chart. A people report has only the breakdown (P3, P8). -->
<script setup lang="ts">
import { isPageBreakdown } from '../../shared/reports'

type Choice = { value: string, label: string }
const props = defineProps<{ people: boolean, rowKeys: Choice[], acrossKeys: Choice[], filterKeys: Choice[], nameOf: (key: string) => string }>()
const rowsBy = defineModel<string | null>('rowsBy', { required: true })
const acrossBy = defineModel<string | null>('acrossBy', { required: true })
const filter = defineModel<{ key: string, values: string[] } | null>('filter', { required: true })
const chart = defineModel<'bar' | 'line' | null>('chart', { required: true })

const { t } = useT()
// The selects hold 'none' where the report holds null.
const orNone = <T extends string>(model: Ref<T | null>) => computed({ get: () => model.value ?? 'none', set: (v: string) => { model.value = v === 'none' ? null : v as T } })
const rows = orNone(rowsBy)
const across = orNone(acrossBy)
const charted = orNone(chart)
const chartItems = computed(() => [{ value: 'none', label: t('reports.builder.chart-none') }, { value: 'bar', label: t('reports.builder.chart-bar') }, { value: 'line', label: t('reports.builder.chart-line') }])

const filterKey = computed({
  get: () => filter.value?.key ?? 'none',
  set: v => filter.value = v === 'none' ? null : { key: v, values: [] },
})
const filterValuesChosen = computed({
  get: () => filter.value?.values ?? [],
  set: (values: string[]) => { if (filter.value) filter.value = { ...filter.value, values } },
})
// A production, season or venue is picked as a record; any other key from its list of values.
const filterIsRecord = computed(() => !!filter.value && isPageBreakdown(filter.value.key) && filter.value.key !== 'day' && filter.value.key !== 'month')
const filterRecord = computed({
  get: () => filter.value?.values[0] ?? null,
  set: (v) => { if (filter.value) filter.value = { ...filter.value, values: v ? [v] : [] } },
})
const { data: filterValues } = useAPI<{ values: Choice[] }>(() => `/api/reports/keys/${filter.value?.key ?? 'none'}/values`, {
  key: computed(() => `reports:key-values:${filter.value?.key ?? ''}`),
  immediate: false,
  watch: [() => filter.value?.key],
  default: () => ({ values: [] }),
})
watch(() => filter.value?.key, (key) => { if (key && !isPageBreakdown(key)) void refreshNuxtData(`reports:key-values:${key}`) }, { immediate: true })
</script>

<template>
  <PageSection :title="t('reports.builder.layout')">
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        :label="t('reports.builder.rows-by')"
        name="rowsBy"
      >
        <USelect
          v-model="rows"
          :items="props.rowKeys"
        />
      </UFormField>
      <template v-if="!people">
        <UFormField
          :label="t('reports.builder.across-by')"
          :help="t('reports.builder.across-by-help')"
          name="acrossBy"
        >
          <USelect
            v-model="across"
            :items="props.acrossKeys"
          />
        </UFormField>
        <UFormField
          :label="t('reports.builder.filter')"
          name="filter"
        >
          <USelect
            v-model="filterKey"
            :items="props.filterKeys"
          />
        </UFormField>
        <UFormField
          v-if="filter && filterIsRecord"
          :label="nameOf(filter.key)"
          name="filter.values"
        >
          <FieldRecord
            v-model="filterRecord"
            :record="`core.${filter.key}`"
          />
        </UFormField>
        <UFormField
          v-else-if="filter"
          :label="t('reports.builder.filter-values', { key: nameOf(filter.key).toLowerCase() })"
          name="filter.values"
        >
          <USelectMenu
            v-model="filterValuesChosen"
            :items="filterValues?.values ?? []"
            value-key="value"
            multiple
          />
        </UFormField>
        <UFormField
          :label="t('reports.builder.chart')"
          name="chart"
        >
          <USelect
            v-model="charted"
            :items="chartItems"
          />
        </UFormField>
      </template>
    </div>
  </PageSection>
</template>
