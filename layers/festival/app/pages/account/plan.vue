<!-- My plan, every festival (A1): each festival I have starred events in, what is still to come
     first, each opening its own plan (P5). -->
<script setup lang="ts">
import type { MyPlan } from '../../../shared/plan'

const { t } = useT()
const { span, brief } = useDates()
const { data, status, error, refresh } = await useAPI<{ plans: MyPlan[] }>('/api/festival/mine/plans', { key: 'festival:plans-mine' })
const coming = computed(() => (data.value?.plans ?? []).filter(p => p.toCome))
const past = computed(() => (data.value?.plans ?? []).filter(p => !p.toCome))

function describe(p: MyPlan): string {
  const parts = [p.firstDay && p.lastDay ? span(p.firstDay, p.lastDay) : null, t('festival.plan.events', { count: p.events })]
  if (p.next) parts.push(t('festival.plan.mine.next', { title: p.next.title, when: brief(p.next.startsAt) }))
  return parts.filter(Boolean).join(' · ')
}

useSeoMeta({ title: () => t('festival.navigation.plans-mine.label') })
</script>

<template>
  <PageFrame
    :title="t('festival.navigation.plans-mine.label')"
    :description="t('festival.plan.mine.help')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.plans.length"
        icon="i-lucide-star"
        :title="t('festival.plan.empty.title')"
        :description="t('festival.plan.empty.description')"
      />
      <div
        v-else
        class="space-y-6"
      >
        <RecordList
          v-if="coming.length"
          :label="t('festival.plan.mine.coming')"
        >
          <RecordListItem
            v-for="p in coming"
            :key="p.festivalId"
            :name="p.name"
            :description="describe(p)"
            :to="`/festival/${p.slug}/plan`"
          />
        </RecordList>
        <CollapsibleDivider
          :label="t('festival.plan.mine.past')"
          :count="past.length"
        >
          <RecordList :label="t('festival.plan.mine.past')">
            <RecordListItem
              v-for="p in past"
              :key="p.festivalId"
              :name="p.name"
              :description="describe(p)"
              :to="`/festival/${p.slug}/plan`"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
