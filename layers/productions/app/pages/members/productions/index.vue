<!-- My productions (S13, PD-05): my open tasks across every production I am on, ticked here, then the
     productions themselves, each with the positions I hold, opening its workspace. -->
<script setup lang="ts">
import type { MyProduction } from '../../../../shared/productions'

const { t } = useT()
const { range, day } = useDates()
const { data, status, error, refresh } = await useAPI<{ productions: MyProduction[] }>('/api/productions/mine', { key: 'productions:mine' })
const current = computed(() => data.value?.productions.filter(p => !p.over) ?? [])
const over = computed(() => data.value?.productions.filter(p => p.over) ?? [])
const showOver = ref(false)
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
              v-if="current.length"
              :label="t('productions.navigation.mine.label')"
              flush
            >
              <RecordListItem
                v-for="p in current"
                :key="p.id"
                :to="`/members/productions/${encodeURIComponent(p.slug)}`"
                icon="i-lucide-drama"
                :name="p.title"
                :description="`${p.positions.join(' · ')} · ${when(p)}`"
              />
            </RecordList>
            <CollapsibleDivider
              v-model:open="showOver"
              :label="t('productions.mine.over')"
              :count="over.length"
            >
              <RecordList
                :label="t('productions.mine.over-label')"
                flush
              >
                <RecordListItem
                  v-for="p in over"
                  :key="p.id"
                  :to="`/members/productions/${encodeURIComponent(p.slug)}`"
                  icon="i-lucide-drama"
                  :name="p.title"
                  :description="`${p.positions.join(' · ')} · ${when(p)}`"
                  muted
                />
              </RecordList>
            </CollapsibleDivider>
          </PageSection>
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
