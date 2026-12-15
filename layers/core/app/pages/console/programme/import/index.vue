<script setup lang="ts">
// Programme imports (C-63): each one with where it is, newest first. A new import is read and
// previewed on its own page; nothing is made until it is applied there.
import type { ImportState } from '../../../../../shared/programme-import'

interface Listed { id: string, kind: 'spreadsheet' | 'pretalx', state: ImportState, season: string, createdAt: number, counts: { total: number, new: number, updated: number } }

const { t } = useT()
const dates = useDates()
const route = useRoute()
const { data, status, error, refresh } = await useAPI<{ imports: Listed[] }>('/api/core/imports', { key: 'core:imports' })
const adding = ref(route.query.new === '1')
const TONES = { previewed: 'info', applying: 'warning', applied: 'success', undoing: 'warning', undone: 'neutral', failed: 'danger' } as const
const nameOf = (i: Listed) => t('core.imports.listed-name', { kind: t(`core.imports.kinds.${i.kind}`), date: dates.day(i.createdAt) })
const describe = (i: Listed) => [i.season, t('core.imports.rows', { count: i.counts.total }), t('core.imports.counts', { made: i.counts.new, updated: i.counts.updated })].join(' · ')
</script>

<template>
  <PageFrame
    :title="t('core.imports.title')"
    :trail="[{ label: t('core.productions.title'), to: '/console/programme/productions' }]"
    :description="t('core.imports.description')"
    width="reading"
  >
    <template #primary>
      <UButton
        :label="t('core.imports.new')"
        icon="i-lucide-file-up"
        @click="adding = true"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.imports.length"
        :title="t('core.imports.empty')"
        :description="t('core.imports.empty-description')"
        icon="i-lucide-file-up"
      />
      <RecordList
        v-else
        :label="t('core.imports.title')"
      >
        <RecordListItem
          v-for="i in data.imports"
          :key="i.id"
          :to="`/console/programme/import/${i.id}`"
          :name="nameOf(i)"
          :description="describe(i)"
        >
          <StatusBadge
            :tone="TONES[i.state]"
            :label="t(`core.imports.states.${i.state}`)"
          />
        </RecordListItem>
      </RecordList>
    </DataBoundary>
    <ProgrammeImportDialog v-model:open="adding" />
  </PageFrame>
</template>
