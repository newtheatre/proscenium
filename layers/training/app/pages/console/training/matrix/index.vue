<!-- K7 Matrix (training-records part 5, "Console"): who can do what, people down and competencies
     across, with a word in every cell. K5 is its list; the filters and the page live in the address. -->
<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import { LAPSING_WITHIN } from '../../../../../shared/lists'
import type { MatrixPage } from '../../../../composables/useMatrix'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { q, competency, within, page, query, exportHref } = useMatrix()
const { data: options } = useAPI<{ competencies: { value: string, label: string }[], canExport: boolean }>('/api/training/console/records/options', { key: 'training:record-options', lazy: true, server: false })
const { data, status, error, refresh } = await useAPI<MatrixPage>('/api/training/console/matrix', { key: 'training:matrix', query })
const ALL = '_all'
const competencies = computed(() => [{ value: ALL, label: t('training.matrix.every-competency') }, ...(options.value?.competencies ?? [])])
const windows = computed(() => [{ value: ALL, label: t('training.matrix.any-time') }, ...LAPSING_WITHIN.map(value => ({ value, label: t('training.records-list.days', { count: Number(value) }) }))])
const pick = (target: Ref<string | undefined>) => computed({ get: () => target.value ?? ALL, set: (v: string) => { target.value = v === ALL ? undefined : v } })
const chosenCompetency = pick(competency)
const chosenWithin = pick(within)
const search = ref(q.value ?? '')
watchDebounced(search, (v) => { q.value = v.trim() || undefined }, { debounce: 300 }) // not-policy: typing pause before searching
const trail = computed(() => [{ label: t('training.navigation.people.label'), to: '/console/training/people' }])
</script>

<template>
  <PageFrame
    :title="t('training.matrix.title')"
    width="full"
    :trail="trail"
  >
    <template
      v-if="options?.canExport"
      #primary
    >
      <UButton
        icon="i-lucide-download"
        :label="t('training.matrix.export')"
        :href="exportHref"
        external
      />
    </template>
    <div class="space-y-4">
      <div class="flex flex-wrap items-end gap-3">
        <UFormField :label="t('training.matrix.search')">
          <UInput
            v-model="search"
            icon="i-lucide-search"
            :placeholder="t('training.matrix.search-placeholder')"
          />
        </UFormField>
        <UFormField :label="t('training.records-list.competency')">
          <USelect
            v-model="chosenCompetency"
            :items="competencies"
          />
        </UFormField>
        <UFormField :label="t('training.records-list.within')">
          <USelect
            v-model="chosenWithin"
            :items="windows"
          />
        </UFormField>
      </div>
      <DataBoundary
        :data="data"
        :status="status"
        :error="error"
        @retry="refresh()"
      >
        <template #default="{ data: m }">
          <EmptyState
            v-if="!m.rows.length"
            icon="i-lucide-grid-3x3"
            :title="t('training.matrix.empty.title')"
            :description="t('training.matrix.empty.description')"
          />
          <template v-else>
            <TrainingMatrixTable :matrix="m" />
            <div
              v-if="m.total > m.size"
              class="flex items-center justify-between gap-3"
            >
              <p class="text-sm text-muted">
                {{ t('training.matrix.people', { count: m.total }) }}
              </p>
              <UPagination
                v-model:page="page"
                :total="m.total"
                :items-per-page="m.size"
              />
            </div>
          </template>
        </template>
      </DataBoundary>
    </div>
  </PageFrame>
</template>
