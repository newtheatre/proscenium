<!-- PD-34, PD-48: the console home card for tasks past their due date (core.home-card), naming the three
     productions most behind, each opening its Tasks tab on Overdue; left off the home while the count is nought. -->
<script setup lang="ts">
interface Behind { productionId: string, title: string, count: number }

defineProps<{ count?: number }>()
const { t } = useT()
const { data } = await useAPI<{ productions: Behind[] }>('/api/productions/overdue', { key: 'productions:overdue', default: () => ({ productions: [] }) })
const items = computed(() => (data.value?.productions ?? []).map(p => ({
  id: p.productionId,
  title: p.title,
  detail: t('productions.home-cards.tasks-overdue-line', { count: p.count }),
  to: `/console/programme/productions/${encodeURIComponent(p.productionId)}?tab=productions.tasks&due=overdue`,
})))
</script>

<template>
  <HomeCardLink
    :text="t('productions.home-cards.tasks-overdue', { count: count ?? 0 })"
    to="/console/programme/productions"
    :action="t('productions.home-cards.tasks-overdue-action')"
  >
    <HomeCardList :items="items" />
  </HomeCardLink>
</template>
