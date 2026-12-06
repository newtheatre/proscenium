<!-- My productions (S13, PD-05): my open tasks across every production I am on, ticked here, then the
     productions themselves, each with the positions I hold, opening its workspace. -->
<script setup lang="ts">
import type { MyProduction } from '../../../../shared/productions'

const { t } = useT()
const { range, day } = useDates()
const { data, status, error, refresh } = await useAPI<{ productions: MyProduction[] }>('/api/productions/mine', { key: 'productions:mine' })
const when = (p: MyProduction) => p.firstStartsAt && p.lastEndsAt ? range(p.firstStartsAt, p.lastEndsAt) : p.firstStartsAt ? day(p.firstStartsAt) : t('productions.mine.no-dates')
</script>

<template>
  <PageFrame
    :title="t('productions.navigation.mine.label')"
    :description="t('productions.mine.help')"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <EmptyState
          v-if="!d.productions.length"
          icon="i-lucide-drama"
          :title="t('productions.mine.empty')"
          :description="t('productions.mine.empty-help')"
        />
        <div
          v-else
          class="space-y-6"
        >
          <ProductionsMyTasks
            :productions="d.productions"
            show-production
          />
          <PageSection :title="t('productions.mine.productions')">
            <RecordList
              :label="t('productions.navigation.mine.label')"
              flush
            >
              <RecordListItem
                v-for="p in d.productions"
                :key="p.id"
                :to="`/members/productions/${encodeURIComponent(p.slug)}`"
                icon="i-lucide-drama"
                :name="p.title"
                :description="`${p.positions.join(' · ')} · ${when(p)}`"
              />
            </RecordList>
          </PageSection>
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
