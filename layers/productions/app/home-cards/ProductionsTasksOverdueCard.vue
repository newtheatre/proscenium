<!-- PD-34, PD-48: the console home card for tasks past their due date (core.home-card), naming the three
     productions most behind, each opening its Tasks tab on Overdue; left off the home while the count is nought. -->
<script setup lang="ts">
interface Behind { productionId: string, title: string, count: number }

defineProps<{ count?: number }>()
const { t } = useT()
const { data } = await useAPI<{ productions: Behind[] }>('/api/productions/overdue', { key: 'productions:overdue', default: () => ({ productions: [] }) })
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('productions.home-cards.tasks-overdue', { count: count ?? 0 }) }}
    </p>
    <ul class="space-y-1 text-sm">
      <li
        v-for="p in data?.productions ?? []"
        :key="p.productionId"
      >
        <ULink
          :to="`/console/programme/productions/${encodeURIComponent(p.productionId)}?tab=productions.tasks&due=overdue`"
          class="text-highlighted hover:underline"
        >
          {{ t('productions.home-cards.tasks-overdue-line', { title: p.title, count: p.count }) }}
        </ULink>
      </li>
    </ul>
  </div>
</template>
