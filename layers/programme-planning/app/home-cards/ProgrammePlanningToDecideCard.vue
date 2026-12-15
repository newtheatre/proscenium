<!-- PP-38: the console home card for the call's proposals waiting for a decision, each season's linking
     to its entries to decide; left off the home while the count is nought. -->
<script setup lang="ts">
import type { ToDecide } from '../../shared/plans'

defineProps<{ count?: number }>()
const { t } = useT()
const { day } = useDates()
const { data } = await useAPI<{ seasons: ToDecide[] }>('/api/programme-planning/to-decide', { key: 'programme-planning:to-decide', default: () => ({ seasons: [] }) })
const closes = computed(() => (data.value?.seasons ?? []).map(s => s.closesAt).filter((at): at is number => at !== null).sort((a, b) => a - b)[0])
const items = computed(() => (data.value?.seasons ?? []).map(s => ({
  id: s.seasonSlug,
  title: s.seasonName,
  detail: t('programme-planning.home-card.to-decide-season', { count: s.count }),
  to: `/console/programme/${encodeURIComponent(s.seasonSlug)}/entries?view=candidates`,
})))
</script>

<template>
  <HomeCardLink
    :text="closes ? t('programme-planning.home-card.to-decide-closes', { count: count ?? 0, date: day(closes) }) : t('programme-planning.home-card.to-decide', { count: count ?? 0 })"
    :to="items.length === 1 ? items[0]!.to : '/console/programme'"
    :action="t('programme-planning.home-card.to-decide-action')"
  >
    <HomeCardList :items="items" />
  </HomeCardLink>
</template>
