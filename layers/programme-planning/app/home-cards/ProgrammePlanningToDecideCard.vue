<!-- PP-38: the console home card for the call's proposals waiting for a decision, each season's linking
     to its entries to decide; left off the home while the count is nought. -->
<script setup lang="ts">
import type { ToDecide } from '../../shared/plans'

defineProps<{ count?: number }>()
const { t } = useT()
const { day } = useDates()
const { data } = await useAPI<{ seasons: ToDecide[] }>('/api/programme-planning/to-decide', { key: 'programme-planning:to-decide', default: () => ({ seasons: [] }) })
const closes = computed(() => (data.value?.seasons ?? []).map(s => s.closesAt).filter((at): at is number => at !== null).sort((a, b) => a - b)[0])
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ closes ? t('programme-planning.home-card.to-decide-closes', { count: count ?? 0, date: day(closes) }) : t('programme-planning.home-card.to-decide', { count: count ?? 0 }) }}
    </p>
    <ul class="space-y-1 text-sm">
      <li
        v-for="s in data?.seasons ?? []"
        :key="s.seasonSlug"
      >
        <ULink
          :to="`/console/programme/${encodeURIComponent(s.seasonSlug)}/entries?view=candidates`"
          class="text-highlighted hover:underline"
        >
          {{ t('programme-planning.home-card.to-decide-season', { season: s.seasonName, count: s.count }) }}
        </ULink>
      </li>
    </ul>
  </div>
</template>
