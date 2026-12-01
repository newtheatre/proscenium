<!-- Festival's My plan card on My account (A1), shown only to someone with a plan: what is next. -->
<script setup lang="ts">
import type { MyPlan } from '../../shared/plan'

const props = defineProps<{ headingId: string }>()
const { t } = useT()
const { brief } = useDates()
const { data } = await useAPI<{ plans: MyPlan[] }>('/api/festival/mine/plans', { key: 'festival:plans-mine' })
const next = computed(() => data.value?.plans[0]?.next)
</script>

<template>
  <AccountCard
    :heading-id="props.headingId"
    :title="t('festival.navigation.plans-mine.label')"
    :description="next ? t('festival.plan.mine.next', { title: next.title, when: brief(next.startsAt) }) : undefined"
    to="/account/plan"
    icon="i-lucide-star"
  />
</template>
